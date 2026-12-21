import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { AuthedJsonTransport } from "../authedTransport";
import { IdentityApiClient } from "../identityApi";
import { verificationGeneration, captureVerificationScope, setVerificationAccount, resetVerificationAccountForTests } from "../verificationPrivacy";
import { clearPendingQueue, installVerificationQueueStore, loadPendingQueue, savePendingItem, VERIFICATION_QUEUE_KEY } from "../verificationQueue";
import { buildPendingItem, serializeQueue } from "../../lib/pendingVerification";
import { __resetInFlight, submitCompletedSession, retryPendingVerifications } from "../verifySession";
import { MovementApiError } from "../movementApi";
import { getLastSession, setLastSession, type FinishedSession } from "../moveSession";
import { stripMotionFromPendingQueue } from "../verificationQueue";
import { motionAllowedFor, setAccountMotionChoice } from "../../lib/motionChoice";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const END = 1_700_000_180_000;
function makeSession(): FinishedSession {
  return {
    clientSessionId: "mv-privacy-session-01", mode: "gps", distanceM: 420,
    durationMs: 180_000, finishedAt: END,
    points: [0, 1, 2, 3].map((i) => ({ latitude: 51.5 + i * 0.0009,
      longitude: -0.12, accuracy: 6, timestamp: END - 180_000 + i * 60_000 })),
  };
}
let session: FinishedSession;
const item = (ownerUserId = "account-a", id = session.clientSessionId) => buildPendingItem({
  ownerUserId, clientSessionId: id, now: END + 1000, reason: "offline",
  observations: { startTime: END - 180_000, endTime: END,
    points: session.points.map((p) => ({ lat: p.latitude, lng: p.longitude, accuracy: p.accuracy!, timestamp: p.timestamp })) },
});
const reply = { verification: { status: "verified", distanceMeters: 420, durationSeconds: 180, traversedHexIds: [] } };
const offline = () => new MovementApiError("network_unavailable", 0, "service_unavailable");
let data = new Map<string, string>();
const adapter = () => ({ getItem: async (key: string) => data.get(key) ?? null,
  setItem: async (key: string, value: string) => { data.set(key, value); },
  removeItem: async (key: string) => { data.delete(key); } });
const originalFetch = globalThis.fetch;
async function gameStoreWithMemoryAdapter() {
  const require = createRequire(process.cwd() + "/package.json");
  const key = require.resolve("@react-native-async-storage/async-storage");
  const previous = require.cache[key];
  require.cache[key] = { exports: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } } as NodeModule;
  try { return (await import("../../store/useGameStore")).useGameStore; }
  finally { if (previous) require.cache[key] = previous; else delete require.cache[key]; }
}
beforeEach(async () => {
  __resetInFlight(); resetVerificationAccountForTests(); data = new Map();
  installVerificationQueueStore(adapter()); await clearPendingQueue();
  // Privacy reset deliberately scrubs the current session object. Each test
  // therefore needs its own valid route rather than reusing erased evidence.
  session = makeSession();
  setLastSession(session);
});
afterEach(() => { globalThis.fetch = originalFetch; });

test("late success after reset publishes neither state nor reconciliation, and erases finished memory", async () => {
  await savePendingItem(item());
  setLastSession(session);
  const response = deferred<any>(); const entered = deferred<void>();
  const states: string[] = [];
  const settled: string[] = [];
  const running = retryPendingVerifications({ client: { submit: () => { entered.resolve(); return response.promise; } } as any,
    ownerUserId: "account-a", now: () => END + 120_000,
    writeState: (_, s) => states.push(s.kind), onSettled: (_, s) => settled.push(s.kind) });
  await entered.promise;
  await clearPendingQueue();
  assert.equal(getLastSession(), null);
  assert.equal(session.points.length, 0, "privacy reset scrubs geometry retained by the summary");
  response.resolve(reply);
  await running;
  assert.deepEqual(states, ["submitting"]);
  assert.deepEqual(settled, []);
  assert.equal(data.get(VERIFICATION_QUEUE_KEY), undefined);
});

test("in-flight ownership and generation isolate reused session IDs and late finalizers", async () => {
  const a = deferred<any>(); const b = deferred<any>(); let callsA = 0; let callsB = 0;
  const deps = (ownerUserId: string, response: typeof a) => ({
    client: { submit: () => {
      if (ownerUserId === "account-a") callsA++; else callsB++;
      return response.promise;
    } } as any,
    ownerUserId, now: () => END + 1000, readState: () => ({ kind: "local" as const }), writeState: () => {},
  });
  const pa = submitCompletedSession(session, deps("account-a", a));
  const pb = submitCompletedSession(session, deps("account-b", b));
  assert.notEqual(pa, pb);
  assert.equal(callsA, 1);
  assert.equal(callsB, 1);
  a.reject(offline()); await pa;
  assert.equal(submitCompletedSession(session, deps("account-b", b)), pb);
  assert.equal(callsB, 1);
  b.reject(offline()); await pb;
  assert.deepEqual((await loadPendingQueue()).map((i) => i.ownerUserId).sort(), ["account-a", "account-b"]);
  await clearPendingQueue();
  assert.equal(data.size, 0);
});

test("serialized read-modify-write retains concurrent sessions", async () => {
  await Promise.all([savePendingItem(item("account-a", "mv-session-000001")), savePendingItem(item("account-a", "mv-session-000002"))]);
  assert.equal((await loadPendingQueue()).length, 2);
});

test("a stale A closure cannot start a request after B has signed in", async () => {
  // This simulates a closure that copied evidence before the account switch;
  // the registered summary object itself is intentionally scrubbed on switch.
  const staleSession = makeSession();
  setVerificationAccount("account-a");
  setVerificationAccount("account-b");
  let calls = 0;
  const state = await submitCompletedSession(staleSession, { client: { submit: async () => { calls++; return reply; } } as any,
    ownerUserId: "account-a", now: () => END + 1000,
    readState: () => ({ kind: "local" }), writeState: () => {} });
  assert.equal(calls, 0);
  assert.equal(state.kind, "pending");
});

test("retained finished evidence cannot be re-enrolled by B or a later A login", async () => {
  await clearPendingQueue();
  let calls = 0;
  for (const ownerUserId of ["account-b", "account-a"]) {
    setVerificationAccount(ownerUserId);
    await submitCompletedSession(session, { client: { submit: async () => { calls++; return reply; } } as any,
      ownerUserId, now: () => END + 1000, readState: () => ({ kind: "local" }), writeState: () => {} });
  }
  assert.equal(calls, 0);
});

test("clear follows already-started writes and prevents stale queued writes", async () => {
  const writing = deferred<void>(); const entered = deferred<void>();
  const base = adapter();
  installVerificationQueueStore({ ...base, setItem: async (key, value) => {
    entered.resolve(); await writing.promise; await base.setItem(key, value);
  } });
  const oldScope = captureVerificationScope("account-a");
  const saving = savePendingItem(item(), oldScope);
  await entered.promise;
  const clearing = clearPendingQueue();
  const staleSaving = savePendingItem(item(), oldScope);
  writing.resolve();
  await Promise.all([saving, clearing, staleSaving]);
  assert.equal(data.size, 0);
});

test("restart preserves honest bounded retry but corrupt queue is durably removed", async () => {
  data.set(VERIFICATION_QUEUE_KEY, serializeQueue([item()]));
  installVerificationQueueStore(adapter()); __resetInFlight();
  assert.equal((await loadPendingQueue()).length, 1);
  data.set(VERIFICATION_QUEUE_KEY, "corrupt");
  assert.deepEqual(await loadPendingQueue(), []);
  assert.equal(data.size, 0);
});

test("queue deletion falls back to an empty tombstone and reports total storage failure", async () => {
  data.set(VERIFICATION_QUEUE_KEY, serializeQueue([item()]));
  installVerificationQueueStore({ ...adapter(), removeItem: async () => { throw Error("unavailable"); } });
  await clearPendingQueue();
  assert.equal(JSON.parse(data.get(VERIFICATION_QUEUE_KEY)!).items.length, 0);
  installVerificationQueueStore({ ...adapter(), removeItem: async () => { throw Error("unavailable"); }, setItem: async () => { throw Error("unavailable"); } });
  await assert.rejects(clearPendingQueue());
});

test("production progress reset awaits erasure and blocks delayed route resurrection", async () => {
  const game = await gameStoreWithMemoryAdapter();
  game.setState({ totalXp: 99 });
  const erase = deferred<void>(); const entered = deferred<void>();
  const submitted = deferred<void>(); const failedRequest = deferred<any>();
  const base = adapter();
  installVerificationQueueStore({ ...base, removeItem: async (key) => { entered.resolve(); await erase.promise; await base.removeItem(key); } });
  const pending = submitCompletedSession(session, { client: { submit: () => { submitted.resolve(); return failedRequest.promise; } } as any,
    ownerUserId: "account-a", now: () => END + 1000, readState: () => ({ kind: "local" }), writeState: () => {} });
  await submitted.promise;
  const reset = game.getState().reset();
  await entered.promise;
  assert.equal(game.getState().totalXp, 99, "reset cannot announce completion ahead of erasure");
  failedRequest.reject(offline()); await pending;
  erase.resolve(); await reset;
  assert.equal(game.getState().totalXp, 0);
  assert.equal(data.size, 0);
});

test("production reset reports total deletion failure and preserves progress for retry", async () => {
  const game = await gameStoreWithMemoryAdapter();
  game.setState({ totalXp: 99 });
  installVerificationQueueStore({ ...adapter(), removeItem: async () => { throw Error("unavailable"); }, setItem: async () => { throw Error("unavailable"); } });
  await assert.rejects(game.getState().reset());
  assert.equal(game.getState().totalXp, 99);
});

for (const phase of ["initial-token", "refresh", "retry-token", "response-json"] as const) {
  test(`A payload cannot cross an account change during ${phase}`, async () => {
    const delayed = deferred<any>(); const reached = deferred<void>();
    let reads = 0; let sends = 0; let statusCalls = 0;
    const transport = new AuthedJsonTransport({ baseUrl: "https://test.invalid",
      loadAccessToken: async () => {
        reads++;
        if (phase === "initial-token" || (phase === "retry-token" && reads === 2)) { reached.resolve(); return delayed.promise; }
        return "account-a-token";
      },
      performRefresh: async () => {
        if (phase === "refresh") { reached.resolve(); return delayed.promise; }
        return { kind: "refreshed" };
      }, error: (status, code) => Object.assign(new Error(code), { status, code }),
    });
    globalThis.fetch = async () => {
      sends++;
      if (phase === "response-json") return { status: 200, ok: true, json: async () => { reached.resolve(); return delayed.promise; } } as Response;
      return new Response("{}", { status: 401 });
    };
    const request = transport.request("/movement/verify", { auth: true, method: "POST", body: { fixture: "a-route" }, onStatus: () => statusCalls++ });
    await reached.promise;
    await clearPendingQueue();
    delayed.resolve(phase === "refresh" ? { kind: "refreshed" } : phase === "response-json" ? {} : "account-b-token");
    await assert.rejects(request, /session_changed/);
    assert.equal(sends, phase === "initial-token" ? 0 : 1);
    assert.equal(statusCalls, 0);
  });
}

test("identity sign-out invalidates a pending route before remote revoke completes", async () => {
  const revoke = deferred<Response>();
  globalThis.fetch = async () => revoke.promise;
  const tokens = { accessToken: "a", refreshToken: "ra", accessTokenExpiresAt: "2099-01-01", refreshTokenExpiresAt: "2099-01-01" };
  let cleared = false;
  const identity = new IdentityApiClient({ baseUrl: "https://test.invalid", store: {
    load: async () => tokens, save: async () => {}, clear: async () => { cleared = true; },
  } });
  const pending = deferred<any>(); const submitted = deferred<void>();
  const running = submitCompletedSession(session, { client: { submit: () => { submitted.resolve(); return pending.promise; } } as any,
    ownerUserId: "account-a", now: () => END + 1000,
    readState: () => ({ kind: "local" }), writeState: () => {} });
  await submitted.promise;
  const generation = verificationGeneration();
  const signingOut = identity.signOut();
  assert.ok(verificationGeneration() > generation);
  pending.reject(offline()); await running;
  assert.equal(data.size, 0);
  revoke.resolve(new Response('{"revoked":true}', { status: 200 })); await signingOut;
  assert.equal(cleared, true);
});

for (const status of [200, 401]) {
  test(`late A refresh (${status}) cannot replace or clear B credentials`, async () => {
    const refresh = deferred<Response>(); const entered = deferred<void>();
    let tokens: any = { accessToken: "a", refreshToken: "ra" };
    const writes: string[] = [];
    const identity = new IdentityApiClient({ baseUrl: "https://test.invalid", store: {
      load: async () => tokens,
      save: async (next) => { writes.push(next.accessToken); tokens = next; },
      clear: async () => { writes.push("clear"); tokens = null; },
    } });
    globalThis.fetch = async (url) => {
      if (String(url).endsWith("/refresh")) { entered.resolve(); return refresh.promise; }
      if (String(url).endsWith("/complete")) return new Response(JSON.stringify({ user: { id: "account-b" }, session: { accessToken: "b", refreshToken: "rb" } }), { status: 200 });
      return new Response("{}", { status: 401 });
    };
    const oldRequest = identity.me();
    const rejection = assert.rejects(oldRequest, /session_changed/);
    await entered.promise;
    await identity.completeEmailOtp("b@example.test", "123456");
    refresh.resolve(new Response(JSON.stringify({ session: { accessToken: "a-rotated", refreshToken: "ra-rotated" } }), { status }));
    await rejection;
    assert.equal(tokens.accessToken, "b");
    assert.deepEqual(writes, ["b"]);
  });
}

test("signout finalizer cannot clear an intervening B login", async () => {
  const revoke = deferred<Response>(); const entered = deferred<void>();
  let tokens: any = { accessToken: "a", refreshToken: "ra" };
  const identity = new IdentityApiClient({ baseUrl: "https://test.invalid", store: {
    load: async () => tokens, save: async (next) => { tokens = next; }, clear: async () => { tokens = null; },
  } });
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/revoke")) { entered.resolve(); return revoke.promise; }
    return new Response(JSON.stringify({ user: { id: "account-b" }, session: { accessToken: "b", refreshToken: "rb" } }), { status: 200 });
  };
  const signingOut = identity.signOut();
  const rejected = assert.rejects(signingOut, /session_changed/);
  await entered.promise;
  await identity.completeEmailOtp("b@example.test", "123456");
  revoke.resolve(new Response("{}", { status: 200 })); await rejected;
  assert.equal(tokens.accessToken, "b");
});

test("a queued step count is resent only while the account's choice is on, and switching off strips it", async () => {
  const withMotion = (id: string) => ({ ...item("account-a", id), motion: { steps: 512 } });
  await savePendingItem(withMotion("mv-session-motion1"));
  const sent: any[] = [];
  await retryPendingVerifications({ client: { submit: async (req: any) => { sent.push(req); throw offline(); } } as any,
    ownerUserId: "account-a", now: () => END + 120_000, motionAllowed: () => false, writeState: () => {} });
  assert.equal(sent.length, 1);
  assert.ok(!("motion" in sent[0]), "an off choice sends no count");
  assert.equal((await loadPendingQueue())[0].motion, undefined, "and the queue entry no longer holds one");

  await savePendingItem(withMotion("mv-session-motion2"));
  assert.deepEqual((await loadPendingQueue()).find((i) => i.clientSessionId === "mv-session-motion2")?.motion, { steps: 512 });
  await stripMotionFromPendingQueue();
  const after = await loadPendingQueue();
  assert.equal(after.length, 2, "the routes stay");
  assert.ok(after.every((i) => i.motion === undefined));
});

for (const how of ["initial", "retry", "retry and re-enable", "unchanged"] as const) {
  test(`a late failure respects the motion choice (${how})`, async () => {
    const owner = "account-a";
    const entered = deferred<void>();
    const response = deferred<never>();
    const retry = how.startsWith("retry");
    const sent: Array<number | undefined> = [];
    setAccountMotionChoice(owner, true);
    try {
      session.motion = { steps: 512 };
      if (retry) await savePendingItem({ ...item(), motion: session.motion });
      const deps = {
        client: { submit: (req: { motion?: { steps: number } }) => {
          sent.push(req.motion?.steps);
          entered.resolve();
          return response.promise;
        } } as any,
        ownerUserId: owner, now: () => END + 120_000,
        motionAllowed: () => motionAllowedFor(owner),
        readState: () => ({ kind: "local" } as const),
        writeState: () => {},
      };
      const running = retry ? retryPendingVerifications(deps) : submitCompletedSession(session, deps);
      await entered.promise;
      if (how !== "unchanged") {
        setAccountMotionChoice(owner, false);
        await stripMotionFromPendingQueue();
        if (how === "retry and re-enable") setAccountMotionChoice(owner, true);
      }
      response.reject(offline());
      await running;
      const held = await loadPendingQueue();
      assert.deepEqual(sent, [512]);
      assert.equal(held.length, 1);
      assert.equal(held[0]!.clientSessionId, session.clientSessionId);
      assert.equal(held[0]!.attempts, retry ? 2 : 1);
      assert.deepEqual(held[0]!.motion, how === "unchanged" ? { steps: 512 } : undefined);
    } finally {
      setAccountMotionChoice(owner, false);
    }
  });
}
