/**
 * Typed client for the MovenRun identity/wallet API.
 *
 * The SERVER is authoritative: this client holds no auth logic beyond
 * attaching the bearer access token (read from the secure store, never from
 * AsyncStorage), transparently refreshing it once on a 401, and surfacing the
 * server's stable error codes. It never generates a wallet, never accepts a
 * seed phrase or private key, and never persists a secret outside the secure
 * store.
 *
 * Base URL comes from `EXPO_PUBLIC_API_URL` (an Expo public env var). When
 * unset, calls fail fast with a clear message rather than hitting a wrong host.
 */
import {
  getSecureSessionStore,
  isSecureSessionStorageError,
  type SecureSessionStore,
  type SecureSessionTokens,
} from "../lib/secureSession";
import type { RefreshOutcome, RestoreKind, UnavailableCode } from "../lib/authLifecycle";
import { deletionOutcomeFromResponse, type DeletionOutcome } from "../lib/accountDeletionCopy";
import { AuthedJsonTransport, type AuthedRequestInit } from "./authedTransport";
import type { AcceptConsentBody, ServerConsentState } from "../lib/legalConsent";
import { verificationGeneration, setVerificationAccount } from "./verificationPrivacy";
import { clearPendingQueue } from "./verificationQueue";

export interface PublicUser {
  id: string;
  status: string;
  createdAt: string;
}

export interface PublicIdentity {
  id: string;
  provider: "supabase" | "email_otp" | "google" | "base_account" | string;
  verificationStatus: string;
  assuranceLevel: string;
  createdAt: string;
}

export interface PublicWallet {
  id: string;
  address: string | null;
  addressChecksum: string | null;
  walletType: "embedded_eoa" | "base_smart_account" | "external_eoa" | "external_smart_account" | string;
  sourceProvider: string;
  chainFamily: string;
  ownershipStatus: "unverified" | "verified" | "revoked" | string;
  isEmbedded: boolean;
  isActive: boolean;
  provisioningState: string | null;
  createdAt: string;
}

/** One row of the session inventory — only privacy-preserving public fields.
 *  The server never sends tokens, hashes, family IDs, user-agent data, or
 *  security versions here, and this client never re-derives them. */
export interface PublicSessionSummary {
  id: string;
  isCurrent: boolean;
  deviceLabel: string;
  status: "active" | "revoked" | "expired" | string;
  assuranceLevel: string;
  issuedAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface SessionEnvelope extends SecureSessionTokens {
  id: string;
  assuranceLevel: string;
  issuedAt: string;
  expiresAt: string;
}

export interface LoginResult {
  user: PublicUser;
  session: SessionEnvelope;
  embeddedWallet: PublicWallet | null;
}

/** A typed API error carrying the server's stable error code. */
export class IdentityApiError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(status: number, code: string) {
    super(`identity api error ${status}: ${code}`);
    this.name = "IdentityApiError";
    this.status = status;
    this.code = code;
  }
}

/**
 * THE base-URL parse — every caller goes through this one function, so a build
 * can never disagree with itself about where the backend lives.
 * Returns null when `EXPO_PUBLIC_API_URL` is unset (a legitimate configuration:
 * local-beta-only builds have no backend).
 */
export function readApiBaseUrl(): string | null {
  const url = process.env.EXPO_PUBLIC_API_URL;
  if (!url) return null;
  return url.replace(/\/+$/, "");
}

/** Whether this build has an account service at all. */
export function isBackendConfigured(): boolean {
  return readApiBaseUrl() !== null;
}

function resolveBaseUrl(): string {
  const url = readApiBaseUrl();
  if (url === null) {
    throw new IdentityApiError(0, "api_base_url_unset");
  }
  return url;
}

/**
 * Build the app's identity client, or null when no backend is configured.
 * Called exactly once, from the app-level bootstrap — screens consume the
 * client held by the auth store instead of constructing their own.
 */
export function createIdentityApiClient(): IdentityApiClient | null {
  const baseUrl = readApiBaseUrl();
  if (baseUrl === null) return null;
  return new IdentityApiClient({ baseUrl });
}

/** Result of restoring a stored session. `restored` carries only non-secret,
 *  server-derived state — never the tokens themselves. */
export type SessionRestoreResult =
  | {
      kind: Extract<RestoreKind, "restored">;
      user: PublicUser;
      identities: PublicIdentity[];
      wallets: PublicWallet[];
    }
  | { kind: "no-session" }
  | { kind: "rejected" }
  /** Carries WHY, so the UI can distinguish an unreachable backend from an
   *  unreadable keystore. Neither says anything about session existence. */
  | { kind: "unavailable"; code: UnavailableCode };

/** How long a sign-in waits for the API: covers a free-tier cold start (about a minute). */
export const SIGN_IN_TIMEOUT_MS = 90_000;

export class IdentityApiClient {
  private credentialWrites: Promise<unknown> = Promise.resolve();
  private writeCredentials(generation: number, work: () => Promise<void>): Promise<void> {
    const run = this.credentialWrites.then(async () => {
      if (generation !== verificationGeneration()) throw new IdentityApiError(0, "session_changed");
      await work();
    });
    this.credentialWrites = run.catch(() => {});
    return run;
  }
  private readonly baseUrl: string;
  private readonly store: SecureSessionStore;
  /**
   * The app's ONE authenticated transport, owned here because identity owns
   * refresh. Exposed so other domain clients (see `movementApi.ts`) share this
   * instance rather than building their own: a second transport would mean a
   * second single-flight slot, and a concurrent 401 across two domains would
   * present the same rotating refresh token twice — which the backend treats
   * as a replay and answers by revoking the whole session family.
   */
  readonly transport: AuthedJsonTransport;

  private readonly signInTimeoutMs: number;
  private waking: Promise<void> | null = null;

  constructor(opts: { baseUrl?: string; store?: SecureSessionStore; signInTimeoutMs?: number } = {}) {
    this.baseUrl = opts.baseUrl ?? resolveBaseUrl();
    this.store = opts.store ?? getSecureSessionStore();
    this.signInTimeoutMs = opts.signInTimeoutMs ?? SIGN_IN_TIMEOUT_MS;
    this.transport = new AuthedJsonTransport({
      baseUrl: this.baseUrl,
      /* A keystore that cannot be READ is not the same as an empty keystore, so
         loadTokens() throws rather than returning null — see below. */
      loadAccessToken: async () => (await this.loadTokens())?.accessToken ?? null,
      performRefresh: () => this.performRefresh(),
      error: (status, code) => new IdentityApiError(status, code),
      // No timeoutMs on purpose: the pre-extraction client had no timeout, and
      // adding one here would change auth-lifecycle behaviour rather than
      // refactor it. New callers opt in per request.
    });
  }

  /**
   * Identity-domain request. Bearer attachment, single-flight refresh, the one
   * bounded retry, JSON handling and error normalisation all belong to
   * {@link AuthedJsonTransport}. This client no longer knows how any of that
   * works, which is the point of the extraction.
   */
  private request<T>(path: string, init: AuthedRequestInit = {}): Promise<T> {
    return this.transport.request<T>(path, init);
  }

  /**
   * Read stored credentials, converting an unreadable keystore into a typed,
   * recoverable client error. `null` therefore means one thing only: there is
   * genuinely no valid stored session.
   */
  private async loadTokens(): Promise<SecureSessionTokens | null> {
    try {
      return await this.store.load();
    } catch (err) {
      if (isSecureSessionStorageError(err) && err.code === "read_unavailable") {
        throw new IdentityApiError(0, "secure_storage_unavailable");
      }
      throw err;
    }
  }

  /**
   * The single bounded refresh attempt, with a typed outcome. Invoked only through the
   * transport's single-flight wrapper, never directly.
   *
   * The distinction matters for security: a server rejection means the
   * credentials are dead and must be cleared, while a network/backend failure
   * means we simply don't know — so the stored credentials are left untouched
   * and the caller surfaces a retryable state instead of signing the user out.
   */
  private async performRefresh(): Promise<RefreshOutcome> {
    const generation = verificationGeneration();
    const stale = () => generation !== verificationGeneration();
    let tokens: SecureSessionTokens | null;
    try {
      tokens = await this.loadTokens();
    } catch {
      // Unreadable keystore: nothing is known and nothing may be deleted.
      return { kind: "unavailable", code: "secure_storage_unavailable" };
    }
    if (stale() || !tokens) return { kind: "no-session" };
    let res: Response;
    try {
      res = await fetch(this.baseUrl + "/identity/auth/refresh", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ refreshToken: tokens.refreshToken }),
      });
    } catch {
      // Transport failure — credentials deliberately NOT cleared.
      return { kind: "unavailable", code: "service_unavailable" };
    }
    if (stale()) return { kind: "no-session" };
    if (res.status >= 500) {
      // The backend is unhealthy; it has not judged these credentials.
      return { kind: "unavailable", code: "service_unavailable" };
    }
    if (!res.ok) {
      // The server rejected the refresh token: fail closed and clear.
      await this.discardCredentials();
      return { kind: "rejected" };
    }
    let data: { session: SessionEnvelope };
    try {
      data = (await res.json()) as { session: SessionEnvelope };
    } catch {
      return { kind: "unavailable", code: "service_unavailable" };
    }
    try {
      if (stale()) return { kind: "no-session" };
      await this.persistSession(data.session, generation);
    } catch {
      if (stale()) return { kind: "no-session" };
      /* The server rotated successfully but the new credentials could not be
         written to the keystore. The OLD refresh token is now `rotated`
         server-side, so presenting it again would be treated as a replay and
         would revoke the entire session family. Drop it and re-authenticate —
         this is the safe direction, and it never reports a persist that did
         not happen. */
      await this.discardCredentials();
      return { kind: "rejected" };
    }
    return { kind: "refreshed" };
  }

  /**
   * Destroy stored credentials that are known to be dead (the server rejected
   * them, or a rotation left them spent).
   *
   * `clear()` already guarantees the credential becomes unloadable whenever the
   * keystore can perform EITHER a delete or a write — a failed delete is
   * neutralised with a tombstone, precisely so a spent refresh token can never
   * be re-presented after a restart and cost the user their other devices.
   *
   * What is tolerated here, and only here, is the residual case where neither
   * is possible: a keystore that can be read but can neither be written nor
   * deleted. No client-side mitigation exists for that — durably remembering
   * anything requires a write, which is the operation that failed — and the
   * outcome returned to the caller is `rejected` regardless, so the app never
   * believes a dead session is alive. Turning it into a rejected promise would
   * only trade a correct sign-out for a bootstrap that never completes.
   */
  private async discardCredentials(): Promise<void> {
    try {
      const generation = verificationGeneration();
      await this.writeCredentials(generation, () => this.store.clear());
    } catch {
      /* Total storage failure — see above. Deliberately tolerated: the returned
         outcome is unchanged, so this can never be mistaken for success. */
    }
  }

  /**
   * Restore a stored session at startup. Performs at most the client's normal
   * bounded refresh, never polls, and never retries on its own — a
   * user-initiated Retry calls this again.
   *
   * `me()` and `listWallets()` run in parallel deliberately (one round trip
   * instead of two on a cold start). That is safe ONLY because a 401 on both
   * funnels into {@link refreshOnce}: exactly one refresh request is sent and
   * both calls retry with the token it produced. Without that, the parallel
   * pair would present the rotating refresh token twice and the server would
   * revoke the whole family as a replay.
   *
   * This method never rejects: every failure is a typed outcome, so a caller
   * awaiting it can never be left hanging or throw into a bootstrap.
   */
  async restoreSession(): Promise<SessionRestoreResult> {
    let tokens: SecureSessionTokens | null;
    try {
      tokens = await this.loadTokens();
    } catch {
      /* The keystore could not be read. That is NOT "no session": nothing is
         deleted, nothing is claimed, and the caller offers a Retry. */
      return { kind: "unavailable", code: "secure_storage_unavailable" };
    }
    // No stored (or no *valid*, unexpired) session material: confirmed signed
    // out. The secure store already deleted anything malformed or expired.
    if (!tokens) return { kind: "no-session" };
    try {
      const [me, wallets] = await Promise.all([this.me(), this.listWallets()]);
      return {
        kind: "restored",
        user: me.user,
        identities: me.identities,
        wallets: wallets.wallets,
      };
    } catch (err) {
      if (err instanceof IdentityApiError) {
        if (err.code === "secure_storage_unavailable") {
          // A read failure mid-flight: still not evidence about the session.
          return { kind: "unavailable", code: "secure_storage_unavailable" };
        }
        if (err.code === "service_unavailable" || err.status >= 500 || err.status === 0) {
          return { kind: "unavailable", code: "service_unavailable" };
        }
        if (err.status === 401 || err.code === "unauthenticated") {
          // The refresh path already cleared the credentials; make sure the
          // device holds nothing dead even if the 401 came from elsewhere.
          await this.discardCredentials();
          return { kind: "rejected" };
        }
      }
      // Anything else is unclassifiable, so fail *safe* rather than closed:
      // never discard credentials we haven't been told are invalid.
      return { kind: "unavailable", code: "service_unavailable" };
    }
  }

  private async persistSession(session: SessionEnvelope, generation = verificationGeneration()): Promise<void> {
    await this.writeCredentials(generation, () => this.store.save({
      accessToken: session.accessToken,
      accessTokenExpiresAt: session.accessTokenExpiresAt,
      refreshToken: session.refreshToken,
      refreshTokenExpiresAt: session.refreshTokenExpiresAt,
    }));
  }

  // ---- auth ---------------------------------------------------------------
  /**
   * Wake the API before a sign-in needs it. The free host sleeps when idle and
   * takes up to about a minute to start, so this runs while the person is
   * still choosing a method or in Google's or the wallet's screens. One call
   * at a time; the answer and any failure are ignored.
   */
  wakeServer(): Promise<void> {
    if (!this.waking) {
      this.waking = this.request<unknown>("/health", { timeoutMs: this.signInTimeoutMs })
        .then(() => undefined, () => undefined)
        .finally(() => { this.waking = null; });
    }
    return this.waking;
  }

  async beginEmailOtp(email: string): Promise<void> {
    await this.request<{ challengeId: string }>("/identity/auth/email/begin", { method: "POST", body: { email } });
  }

  /**
   * Verify a one-time code. Resolves ONLY when the server confirmed the login
   * AND the session was persisted — those two together are the authentication
   * commit point. A persist failure surfaces as a typed public code so the app
   * never claims a sign-in whose credentials were not stored.
   */
  async completeEmailOtp(email: string, code: string, deviceLabel?: string): Promise<LoginResult> {
    return this.signIn("/identity/auth/email/complete", deviceLabel === undefined ? { email, code } : { email, code, deviceLabel });
  }

  /** "Continue with Google": hand the Supabase session from Google sign-in to MovenRun. */
  async completeGoogleSignIn(supabaseAccessToken: string, deviceLabel?: string): Promise<LoginResult> {
    return this.signIn("/identity/auth/google/complete", deviceLabel === undefined
      ? { accessToken: supabaseAccessToken }
      : { accessToken: supabaseAccessToken, deviceLabel });
  }

  /** "Continue with Wallet": spend the one-time code from the wallet sign-in page with this device's verifier. */
  async exchangeWalletSignIn(code: string, codeVerifier: string, deviceLabel?: string): Promise<LoginResult> {
    return this.signIn("/identity/auth/wallet/exchange", deviceLabel === undefined
      ? { code, codeVerifier }
      : { code, codeVerifier, deviceLabel });
  }

  /** Every sign-in method ends here: the server's answer is committed only once the session is stored. */
  private async signIn(path: string, body: Record<string, string>): Promise<LoginResult> {
    const startedGeneration = verificationGeneration();
    // Bounded, so a server that never answers ends in a retry message rather
    // than a spinner. Long enough for the free host to wake from sleep.
    const result = await this.request<LoginResult>(path, { method: "POST", body, timeoutMs: this.signInTimeoutMs });
    try {
      if (startedGeneration !== verificationGeneration()) throw new IdentityApiError(0, "session_changed");
      const clearing = clearPendingQueue({ signedInAs: result.user.id });
      void clearing.catch(() => {});
      const generation = verificationGeneration();
      await clearing;
      await this.persistSession(result.session, generation);
      setVerificationAccount(result.user.id);
    } catch {
      throw new IdentityApiError(0, "secure_storage_unavailable");
    }
    return result;
  }

  async signOut(): Promise<void> {
    setVerificationAccount(null);
    const clearing = clearPendingQueue();
    void clearing.catch(() => {});
    const generation = verificationGeneration();
    try {
      await this.request<{ revoked: boolean }>("/identity/session/revoke", { method: "POST", auth: true });
    } finally {
      // Always clear local credentials, even when the revoke call failed —
      // clear() itself propagates a storage failure (fail closed).
      await Promise.all([clearing, this.writeCredentials(generation, () => this.store.clear())]);
    }
  }

  /** Revoke EVERY session for the user server-side (bumps the server's
   *  security version, killing all devices' tokens), then clear local
   *  credentials. */
  async signOutEverywhere(): Promise<void> {
    setVerificationAccount(null);
    const clearing = clearPendingQueue();
    void clearing.catch(() => {});
    const generation = verificationGeneration();
    try {
      await this.request<{ revoked: number }>("/identity/session/revoke-all", { method: "POST", auth: true });
    } finally {
      await Promise.all([clearing, this.writeCredentials(generation, () => this.store.clear())]);
    }
  }

  /**
   * Request deletion of the signed-in account and everything the server holds
   * for it. Resolves "completed" only when the response confirms completion
   * including the sign-in record; otherwise "requested". Local credentials and queued verifications are cleared only after
   * the server confirms, so a failed request leaves the person signed in and
   * able to try again instead of locally signed out with a live account.
   */
  async deleteAccount(): Promise<DeletionOutcome> {
    const body = await this.request<unknown>("/identity/account/delete", {
      method: "POST",
      auth: true,
      body: { confirm: "DELETE" },
    });
    setVerificationAccount(null);
    const clearing = clearPendingQueue();
    void clearing.catch(() => {});
    const generation = verificationGeneration();
    await Promise.all([clearing, this.writeCredentials(generation, () => this.store.clear())]);
    return deletionOutcomeFromResponse(body);
  }

  // ---- terms and privacy consent ------------------------------------------
  /** Whether this account accepted the terms version the server carries. */
  getLegalConsent(): Promise<ServerConsentState> {
    return this.request("/identity/legal/consent", { auth: true });
  }
  /** Record acceptance. The server takes the account from the session. */
  acceptLegalConsent(body: AcceptConsentBody): Promise<ServerConsentState> {
    return this.request("/identity/legal/consent", { method: "POST", auth: true, body });
  }
  /** Switch the optional motion sensor consent on or off. */
  setMotionSensorConsent(motionSensors: boolean): Promise<ServerConsentState> {
    return this.request("/identity/legal/consent/motion", { method: "POST", auth: true, body: { motionSensors } });
  }

  // ---- reads --------------------------------------------------------------
  me(): Promise<{ user: PublicUser; session: SessionEnvelope; identities: PublicIdentity[] }> {
    return this.request("/identity/me", { auth: true });
  }
  listWallets(): Promise<{ wallets: PublicWallet[] }> {
    return this.request("/identity/wallets", { auth: true });
  }
  listIdentities(): Promise<{ identities: PublicIdentity[] }> {
    return this.request("/identity/identities", { auth: true });
  }

  // ---- session management -------------------------------------------------
  /** The caller's session inventory (current first, server-ordered, bounded). */
  listSessions(): Promise<{ sessions: PublicSessionSummary[] }> {
    return this.request("/identity/sessions", { auth: true });
  }

  /** Revoke ONE other session by its opaque public id. The server refuses the
   *  current session (409) and answers foreign/nonexistent ids with an
   *  indistinguishable 404. Idempotent for already-settled owned sessions. */
  revokeSession(sessionId: string): Promise<{ revoked: boolean }> {
    return this.request(`/identity/sessions/${encodeURIComponent(sessionId)}/revoke`, {
      method: "POST",
      auth: true,
    });
  }

  /** Revoke every OTHER active session, keeping this device signed in. Local
   *  credentials are deliberately NOT cleared — the current session survives. */
  revokeOtherSessions(): Promise<{ revoked: number }> {
    return this.request("/identity/session/revoke-others", { method: "POST", auth: true });
  }

  // ---- wallet actions -----------------------------------------------------
  setActiveWallet(walletId: string): Promise<{ wallet: PublicWallet }> {
    return this.request("/identity/wallets/active", { method: "POST", auth: true, body: { walletId } });
  }
  revokeWallet(walletId: string): Promise<{ wallet: PublicWallet }> {
    return this.request("/identity/wallets/revoke", { method: "POST", auth: true, body: { walletId } });
  }
  beginWalletLink(input: {
    action: "link_external_wallet" | "base_account_login";
    address: string;
    chainId: number;
    walletType: PublicWallet["walletType"];
  }): Promise<{ nonce: string; message: string; expiresAt: string }> {
    return this.request("/identity/wallets/link/begin", { method: "POST", auth: true, body: input });
  }
}
