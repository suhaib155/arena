/**
 * The app opens before a slow server has answered. What the answer may and may
 * not do to a walk that has started meanwhile.
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createSecureSessionStore } from "../../lib/secureSession";
import { createTestSecureBackend } from "../../lib/secureSession.testBackend";
import { draftVerdict } from "../../lib/walkDraft";
import { IdentityApiClient } from "../../services/identityApi";
import { onVerificationPrivacyReset, resetVerificationAccountForTests } from "../../services/verificationPrivacy";
import { holdForWalk } from "../../services/walkInProgress";
import { resetAuthBootstrapForTests, useAuthStore } from "../useAuthStore";

const FUTURE = () => new Date(Date.now() + 3_600_000).toISOString();
const state = () => useAuthStore.getState();
const reply = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body }) as unknown as Response;
const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

/** A server on which this player is signed in. */
const server = (id: string) => (async (input: unknown) => String(input).endsWith("/identity/wallets")
  ? reply(200, { wallets: [] })
  : reply(200, { user: { id, status: "active", createdAt: FUTURE() }, session: {}, identities: [] })) as typeof fetch;

/** A signed-in player's start with a server that answers when told to. */
async function slowStart() {
  const store = createSecureSessionStore(createTestSecureBackend());
  const saveSession = () => store.save({ accessToken: "a", accessTokenExpiresAt: FUTURE(), refreshToken: "r", refreshTokenExpiresAt: FUTURE() });
  await saveSession();
  let answer!: (signedIn: boolean) => void;
  const answered = new Promise<boolean>((resolve) => { answer = resolve; });
  globalThis.fetch = (async (input: string) => {
    if (!(await answered)) return reply(401, { error: { code: "session_expired" } });
    return server("usr_1")(input);
  }) as typeof fetch;
  resetAuthBootstrapForTests();
  resetVerificationAccountForTests();
  useAuthStore.setState({ status: "unknown", operation: "idle", lastRestore: null, authErrorCode: null, restoreErrorCode: null,
    restoreErrorAcknowledged: false, user: null, identities: [], wallets: [],
    client: new IdentityApiClient({ baseUrl: "https://identity.test", store }) });
  const restore = state().initialize();
  await settle();
  assert.equal(state().status, "restoring");
  let erased = 0;
  const stop = onVerificationPrivacyReset(() => { erased += 1; });
  return { restore, answer, saveSession, erased: () => erased, stop };
}

test("once the wait is over, an unsaved walk is offered before a new one can replace it", async () => {
  const s = await slowStart();
  const viewer = () => ({ status: state().status, userId: null, restoreSettled: state().lastRestore !== null });
  assert.equal(draftVerdict({ kind: "account", userId: "usr_1" }, viewer()), "wait");
  state().continueWithoutWaiting();
  assert.equal(draftVerdict({ kind: "account", userId: "usr_1" }, viewer()), "offer");
  assert.equal(state().restoreErrorAcknowledged, true, "no error page over the app");
  s.answer(true);
  await s.restore;
  assert.equal(state().status, "signedIn", "and the answer still counts when it comes");
  assert.equal(s.erased(), 0, "without touching a walk in progress");
  s.stop();
});

test("a sign-in found to be over does not erase the walk on screen; it waits for it", async (t: TestContext) => {
  const s = await slowStart();
  state().continueWithoutWaiting();
  const walkClosed = holdForWalk();
  t.mock.timers.enable({ apis: ["setTimeout"] });
  s.answer(false);
  await settle();
  assert.equal(s.erased(), 0);
  assert.equal(state().status, "unknown");

  /* Finish: the live screen closes and the summary opens. */
  walkClosed();
  const summaryClosed = holdForWalk();
  t.mock.timers.tick(5_000);
  await settle();
  assert.equal(s.erased(), 0, "nor the summary");

  summaryClosed();
  t.mock.timers.tick(1_000);
  await s.restore;
  assert.equal(state().status, "signedOut");
  assert.ok(s.erased() > 0);
  s.stop();
});

test("signing in never hangs on an open walk", async () => {
  const s = await slowStart();
  state().continueWithoutWaiting();
  const closed = holdForWalk();
  const signIn = state().signInWith(async () => {
    globalThis.fetch = server("usr_2");
    await s.saveSession();
    return { user: { id: "usr_2", status: "active", createdAt: FUTURE() } } as never;
  });
  await settle();
  s.answer(false);
  assert.equal(await signIn, true);
  assert.equal(state().user?.id, "usr_2");
  closed();
  s.stop();
});

test("a request the phone lost ends after a while instead of never", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = await slowStart();
  state().continueWithoutWaiting();
  t.mock.timers.tick(90_000);
  await s.restore;
  assert.equal(state().status, "unknown");
  assert.equal(state().restoreErrorCode, "service_unavailable");
  s.stop();
});
