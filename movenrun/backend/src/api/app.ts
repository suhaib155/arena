import express from "express";
import {
  users, authIdentities, authSessions, emailOtpChallenges, securityAuditEvents, wallets, walletLinkChallenges,
  accountCapacity, walletSignInChallenges, pendingAuthUserDeletions, walletSignInHandoffs, authUserCreations, googleSignInExchanges,
  legalConsents,
} from "../db/identity.schema.js";
import { movementVerifications } from "../db/movement.schema.js";
import { adminAuditLog, adminFlags, adminMembers, adminSessions, runReviews, userModeration } from "../db/admin.schema.js";
import { getDb } from "../db/client.js";
import { getIdentityConfig } from "../identity/config.js";
import { createDrizzleStores } from "../identity/repositories/drizzle/stores.js";
import { createIdentityServices } from "../identity/http/wiring.js";
import { createIdentityRouter } from "../identity/http/router.js";
import { createProductionMovementRouter } from "../movement/http/productionRouter.js";
import { createDrizzleAccountDeletionStore } from "../identity/accountDeletion.js";
import { createDrizzleLegalConsentStore } from "../identity/legal/legalConsent.js";
import { SupabaseAuthClient, SupabaseTokenVerifier } from "../identity/providers/supabaseAuth.js";
import { EoaSignatureVerifier } from "../identity/providers/eoaVerifier.js";
import { createDrizzleSignInStores } from "../identity/repositories/signInStores.js";
import { DEFAULT_WALLET_CHAIN_ID, SupabaseSignInService } from "../identity/services/supabaseSignIn.service.js";
import { createCorsMiddleware, createSecurityHeadersMiddleware } from "../middleware/security.js";
import { createGlobalRateLimiter, createWriteRateLimiter } from "../middleware/rateLimit.js";
import type { ApiConfig } from "./config.js";
import { createErrorHandler } from "./errorHandler.js";
import { createMaintenance } from "./maintenance.js";
import { createMovementPauseGate } from "./movementGate.js";
import { trustProxySetting } from "./trustedProxies.js";
import { AdminService } from "../admin/service.js";
import { createAdminRouter } from "../admin/router.js";
import { createDrizzleAdminStore, readFlag } from "../admin/drizzleStore.js";
import { createSecretBox, parseSecretBoxKey } from "../admin/secretBox.js";
import { CURRENT_LEGAL_VERSION } from "../identity/legal/legalConsent.js";

export function createApiApp(config: ApiConfig) {
  // Sign-in is Google or wallet through Supabase Auth only. The email-code
  // service is never wired here, whatever the environment holds, so no
  // deployment of this API can send a code or accept one.
  const db = getDb();
  const identityConfig = getIdentityConfig();
  const stores = createDrizzleStores(db);
  const identity = createIdentityServices(stores, identityConfig, { emailDelivery: null });
  const supabaseSignIn = new SupabaseSignInService({
    tokens: new SupabaseTokenVerifier(config.supabase),
    auth: new SupabaseAuthClient(config.supabase),
    stores,
    signIn: createDrizzleSignInStores(db),
    eoaVerifier: new EoaSignatureVerifier(),
    config: { authDomain: config.IDENTITY_AUTH_DOMAIN, chainId: identityConfig.allowedChainIds[0] ?? DEFAULT_WALLET_CHAIN_ID },
  });
  const accountDeletion = createDrizzleAccountDeletionStore(db);
  // Admin panel (src/admin). Without ADMIN_TOTP_KEY every admin route answers
  // admin_not_configured: two-step sign-in cannot work without it, so the
  // panel stays shut rather than run with a weaker sign-in.
  const adminKey = parseSecretBoxKey(process.env.ADMIN_TOTP_KEY);
  const admin = new AdminService({
    store: createDrizzleAdminStore(db),
    secretBox: adminKey ? createSecretBox(adminKey) : null,
    pepper: identityConfig.sessionPepper,
    verifyPlayer: async (token) => {
      const session = await identity.sessions.verifyAccess(token);
      return { userId: session.userId, securityVersion: session.securityVersion };
    },
    erasePlayer: async (userId) => {
      const { providerSubjects, ...counts } = await accountDeletion.erase(userId);
      if (providerSubjects.length) await supabaseSignIn.removeProviderUsers(providerSubjects);
      return counts as unknown as Record<string, number>;
    },
    currentLegalVersion: CURRENT_LEGAL_VERSION,
  });
  // Background clean-up, run when due on start, after requests and once a
  // minute while awake, so a free host that sleeps still catches up on wake
  // (see maintenance.ts). Nothing here guards a request: the cap, quota,
  // expiry and revocation are checked in the database when used.
  //  - Provider users left by an erased account (provider unreachable at the
  //    time) and by wallet codes the app never collected.
  //  - Provider users that never became a MovenRun account (sweepOrphanProviderUsers).
  //  - Sign-in sessions a week past their refresh expiry: every refresh adds
  //    a row, and Supabase Free holds 500 MB (FREE_HOSTING_READINESS.md).
  const maintenance = createMaintenance([
    {
      name: "pending sign-in deletions",
      everyMs: 5 * 60 * 1000,
      run: async () => (await supabaseSignIn.expireHandoffs()) + (await supabaseSignIn.retryPendingDeletions()),
    },
    { name: "unused sign-in records", everyMs: 30 * 60 * 1000, run: () => supabaseSignIn.sweepOrphanProviderUsers() },
    // Counts only: logs how many provider deletions have waited over a day.
    { name: "pending sign-in deletion age", everyMs: 60 * 60 * 1000, run: async () => { await supabaseSignIn.reportPendingDeletions(); return 0; } },
    { name: "expired sign-in sessions", everyMs: 60 * 60 * 1000, run: () => identity.sessions.pruneExpiredSessions() },
    { name: "ended suspensions", everyMs: 10 * 60 * 1000, run: () => admin.liftExpiredSuspensions() },
  ]);
  maintenance.start();
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", trustProxySetting(config.TRUST_PROXY, config.TRUST_PROXY_HOPS));
  app.use(maintenance.afterResponse);
  app.use(createSecurityHeadersMiddleware(), createCorsMiddleware(config));
  // Identity responses carry tokens and codes; a refusal before the router
  // (rate limit, oversized or unreadable body) is not cached either.
  app.use("/identity", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Pragma", "no-cache");
    next();
  });
  app.use(createGlobalRateLimiter(config));
  app.get("/health", (_req, res) => { res.json({ status: "ok" }); });
  app.get("/ready", async (_req, res) => {
    try {
      // Probe migrated columns, not just database connectivity. No rows or
      // coordinates are selected and no connection errors reach the logs.
      for (const table of [users, authIdentities, authSessions, emailOtpChallenges, securityAuditEvents, wallets, walletLinkChallenges,
        accountCapacity, walletSignInChallenges, pendingAuthUserDeletions, walletSignInHandoffs, authUserCreations, googleSignInExchanges, legalConsents, movementVerifications]) {
        await db.select().from(table).limit(0);
      }
      res.json({ status: "ready", database: "ready", signIn: "supabase" });
    } catch {
      res.status(503).json({ status: "unavailable" });
    }
  });
  // Operational readiness, separate from /ready so the host's health check
  // does not depend on it: the admin and safety tables can be read and the
  // upload kill switch has a known state. A monitor should alert on a 503
  // here; competitive features should stay off while it fails.
  app.get("/ready/ops", async (_req, res) => {
    try {
      for (const table of [adminMembers, adminSessions, adminAuditLog, userModeration, runReviews, adminFlags]) {
        await db.select().from(table).limit(0);
      }
      const uploadsPaused = await readFlag(db, "movement_uploads_paused");
      res.json({ status: "ready", safetyControls: "known", uploadsPaused });
    } catch {
      res.status(503).json({ status: "unavailable", safetyControls: "unknown" });
    }
  });
  // Authentication entry is public, but still subject to the write limit,
  // checked before any body is read.
  app.use("/identity/auth", createWriteRateLimiter(config));
  // Identity bodies are a token, a signed message or a code: a few kilobytes
  // at most. Only a movement session (up to 10,000 points) needs more, so the
  // larger limit applies there alone and nobody can make the public sign-in
  // routes parse megabytes.
  app.use("/identity", express.json({ limit: "32kb" }));
  app.use("/admin", express.json({ limit: "16kb" }));
  app.use("/movement", express.json({ limit: "2mb" }));
  app.use("/identity", createIdentityRouter(identity, {
    accountDeletion,
    supabaseSignIn,
    emailOtpEnabled: false,
    legalConsents: createDrizzleLegalConsentStore(db),
  }));
  app.use("/admin", createAdminRouter(admin));
  // Kill switch: while an admin has paused uploads, new runs are refused with
  // a clear code the app can show. An unreadable switch also refuses uploads
  // (see movementGate.ts); the phone keeps the run and retries.
  app.use("/movement", createMovementPauseGate(() => readFlag(db, "movement_uploads_paused")));
  app.use("/movement", createProductionMovementRouter(config));
  app.use((_req, res) => { res.status(404).json({ error: "not_found" }); });
  // Logs one line per unhandled error; never request bodies, tokens, provider responses or raw GPS (errorHandler.ts).
  app.use(createErrorHandler());
  return app;
}
