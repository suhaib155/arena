/**
 * A walk survives the app being closed.
 *
 * Each "closed app" below throws away everything the process held and starts
 * again from the file alone, which is all a real restart has. The walk itself is
 * driven through the real lifecycle, clock, fix filter and evidence store. The
 * routes are synthetic points in open ocean; nothing here has run on a phone.
 */
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspectFix } from "@movenrun/shared/measurement";
import { activeMs } from "@movenrun/shared/session";

import { finishedSessionFrom } from "../../lib/finishedSession";
import type { TrackPoint } from "../../lib/geo";
import { isVerifiable, toSubmission } from "../../lib/movementVerification";
import { createSealPreview, sealFinishedRoute } from "../../lib/sealPreview";
import { createSessionClock } from "../../lib/sessionClock";
import { finish, idleLifecycle, pause, requestStart, resume, trackerStarted } from "../../lib/sessionLifecycle";
import type { TrackingGap } from "../../lib/trackPoints";
import {
  DRAFT_INTERVAL_MS, draftVerdict, MAX_DRAFT_AGE_MS, parseWalkDraft, serializeWalkDraft, walkOwner,
  type Viewer, type WalkDraft, type WalkOwner,
} from "../../lib/walkDraft";
import { clearLastSession, setLastSession, type FinishedSession } from "../moveSession";
import { captureVerificationScope, resetVerificationAccountForTests, setVerificationAccount } from "../verificationPrivacy";
import { clearPendingQueue, installVerificationQueueStore } from "../verificationQueue";
import {
  discardWalkDraft, eraseWalkDraft, installWalkDraftFile, loadWalkDraft, saveWalkDraft, sweepWalkDraft, type WalkDraftFile,
} from "../walkDraftStore";

const START = Date.UTC(2026, 11, 22, 7, 0, 0);
const GUEST: Viewer = { status: "signedOut", userId: null, restoreSettled: true };
const ANA: Viewer = { status: "signedIn", userId: "ana", restoreSettled: true };
const guest: WalkOwner = { kind: "guest" };
const ana: WalkOwner = { kind: "account", userId: "ana" };

let disk: string | null;
let failing: { write?: boolean; remove?: boolean };
const memoryFile = (): WalkDraftFile => ({
  read: async () => disk,
  write: async (text) => { if (failing.write) throw new Error("disk full"); disk = text; },
  remove: async () => { if (failing.remove) throw new Error("locked"); disk = null; },
});
/** The process is gone. Only the file is left. */
function appClosed() {
  installWalkDraftFile(memoryFile());
  resetVerificationAccountForTests();
}

/** A walk recorded the way the live screen records one, on a virtual clock. */
function walk(id = "mv-walk-draft-0001") {
  let time = 0, metres = 0;
  const clock = createSessionClock(() => START + time, () => 1000.25 + time);
  let life = trackerStarted(requestStart(idleLifecycle()).lifecycle, { clientSessionId: id, at: clock.now() }).lifecycle;
  const evidence = createSealPreview(life.rulesVersion!, () => life.pauses)!;
  const gaps: TrackingGap[] = [];
  let anchor: TrackPoint | null = null, openGap: number | null = null, broken = false;
  const endedNow = (): FinishedSession => finishedSessionFrom({
    lifecycle: finish(life, clock.now()).lifecycle, mode: "gps", points: evidence.snapshot(),
    evidenceStatus: evidence.evidenceStatus, distanceM: evidence.distanceMeters, gaps,
    openGapStarts: [openGap], steps: Math.round(metres / 0.7), displaySeed: anchor,
  })!;
  return {
    /** Walk at 1.4 m/s with a fix every 15 s. */
    go(seconds: number) {
      for (let s = 0; s < seconds; s += 15) {
        time += 15_000; metres += 21;
        const fix: TrackPoint = { latitude: -30 + metres / 111_320, longitude: -140, accuracy: 6,
          timestamp: clock.now(), speed: 1.4, ...(broken ? { breakBefore: true } : {}) };
        if (!inspectFix(broken ? null : anchor, fix, clock.now()).accepted) continue;
        anchor = fix; broken = false; evidence.push(fix);
      }
    },
    pause() { life = pause(life, clock.now()).lifecycle; broken = true; },
    resume() { life = resume(life, clock.now()).lifecycle; },
    wait(ms: number) { time += ms; },
    interrupt() { openGap = clock.now(); },
    now: () => START + time,
    endedNow,
    keep: (owner: WalkOwner = guest, finished = false) => saveWalkDraft({
      session: endedNow(), finished, owner, scope: captureVerificationScope(null), now: START + time }),
  };
}

beforeEach(() => {
  disk = null; failing = {};
  installVerificationQueueStore(null);
  appClosed();
});
afterEach(() => { clearLastSession(); });

test("app closed in the middle of a walk: the walk comes back up to the last copy, and no further", async () => {
  const w = walk();
  w.go(600);
  await w.keep();
  const stored = w.endedNow();
  const storedAt = w.now();
  w.go(15); // recorded after the last copy, before the next one
  assert.ok(w.now() - storedAt < DRAFT_INTERVAL_MS);
  appClosed();

  const found = await loadWalkDraft(GUEST, { now: w.now() + 3_600_000 });
  assert.ok(found);
  assert.equal(found.finished, false);
  assert.equal(found.session.cutShort, true, "the summary must be able to say it was cut short");
  assert.deepEqual(found.session.points, stored.points);
  assert.equal(found.session.distanceM, stored.distanceM);
  assert.equal(found.session.durationMs, 600_000, "an hour with the app closed is not walking time");
  assert.equal(found.session.finishedAt, START + 600_000);
  assert.equal(found.session.clientSessionId, "mv-walk-draft-0001", "the same walk, so it can never count twice");
  assert.deepEqual(found.session.motion, stored.motion);
});

test("a walk brought back is sent to the server exactly as a finished one would be", async () => {
  const w = walk();
  w.go(300); w.pause(); w.wait(60_000); w.resume(); w.go(300);
  await w.keep(ana, true);
  const live = w.endedNow();
  appClosed();
  const found = await loadWalkDraft(ANA, { now: w.now() });
  assert.ok(found);
  assert.equal(found.session.cutShort, undefined, "Finish was pressed, so nothing was cut short");
  assert.deepEqual(toSubmission(found.session), toSubmission(live));
  assert.equal(found.session.durationMs, activeMs(live.session!));
  assert.deepEqual(sealFinishedRoute(found.session), sealFinishedRoute(live));
  assert.equal(isVerifiable({ mode: "gps", finished: true, saveable: true, points: found.session.points }), true);
  const sent = toSubmission(found.session);
  for (const t of [sent.session!.startedAt, sent.session!.finishedAt, ...sent.observations.points.map((p) => p.timestamp)]) {
    assert.ok(Number.isInteger(t), "the server refuses fractions of a millisecond");
  }
});

test("app closed while paused: the pause adds no time", async () => {
  const w = walk();
  w.go(450);
  await w.keep(); // Pause writes just before it opens the pause
  w.pause(); w.wait(40 * 60_000);
  appClosed();
  const found = await loadWalkDraft(GUEST, { now: w.now() });
  assert.equal(found?.session.durationMs, 450_000);
  assert.equal(found?.session.finishedAt, START + 450_000);
});

test("an interruption still open at the last copy is reported, not hidden", async () => {
  const w = walk();
  w.go(450); w.interrupt(); w.wait(20_000);
  await w.keep();
  appClosed();
  const found = await loadWalkDraft(GUEST, { now: w.now() });
  assert.deepEqual(found?.session.gaps, [{ startedAt: START + 450_000, endedAt: START + 470_000 }]);
});

test("nothing reaches storage before the walk is long enough to be saved, or from a demo", async () => {
  const w = walk();
  w.go(90);
  await w.keep();
  assert.equal(disk, null);
  w.go(120);
  await saveWalkDraft({ session: { ...w.endedNow(), mode: "demo" }, finished: true, owner: guest,
    scope: captureVerificationScope(null), now: w.now() });
  assert.equal(disk, null);
  await w.keep();
  assert.ok(disk);
});

test("a new walk leaves the old one alone until it is worth keeping itself", async () => {
  const old = walk("mv-walk-draft-old1");
  old.go(600);
  await old.keep();
  appClosed();
  const next = walk("mv-walk-draft-new1");
  next.go(60);
  await next.keep();
  await discardWalkDraft("mv-walk-draft-new1"); // thrown away after a minute
  assert.equal((await loadWalkDraft(GUEST, { now: old.now() }))?.session.clientSessionId, "mv-walk-draft-old1");
  next.go(600);
  await next.keep();
  assert.equal((await loadWalkDraft(GUEST, { now: next.now() }))?.session.clientSessionId, "mv-walk-draft-new1");
});

test("leaving the summary deletes the copy, and an empty summary deletes nothing", async () => {
  const w = walk();
  w.go(600);
  await w.keep(guest, true);
  clearLastSession(); // the summary opened with no session, for example from an old link
  await loadWalkDraft(GUEST, { now: w.now() });
  assert.ok(disk);
  setLastSession(w.endedNow());
  clearLastSession();
  assert.equal(await loadWalkDraft(GUEST, { now: w.now() }), null);
  assert.equal(disk, null);
});

test("a walk that was saved just before the app closed is not offered again", async () => {
  const w = walk();
  w.go(600);
  await w.keep();
  appClosed();
  assert.equal(await loadWalkDraft(GUEST, { now: w.now(), isSaved: (id) => id === "mv-walk-draft-0001" }), null);
  assert.equal(disk, null);
});

test("after 24 hours the copy is deleted the next time the app looks, whichever way the phone clock moved", async () => {
  for (const later of [MAX_DRAFT_AGE_MS + 1, -(MAX_DRAFT_AGE_MS + 1)]) {
    const w = walk();
    w.go(600);
    await w.keep();
    appClosed();
    assert.ok(await loadWalkDraft(GUEST, { now: w.now() + MAX_DRAFT_AGE_MS - 1 }));
    assert.equal(await loadWalkDraft(GUEST, { now: w.now() + later }), null);
    assert.equal(disk, null);
  }
});

test("age is enforced even while the app does not know who is signed in", async () => {
  const w = walk();
  w.go(600);
  await w.keep(ana);
  appClosed();
  await loadWalkDraft({ status: "restoring", userId: null, restoreSettled: false }, { now: w.now() + MAX_DRAFT_AGE_MS + 1 });
  assert.equal(disk, null);
});

/* ── whose walk it is ─────────────────────────────────────────────────────── */

test("a walk is offered only to the player it belongs to", () => {
  const offline: Viewer = { status: "unknown", userId: null, restoreSettled: true };
  const starting: Viewer = { status: "restoring", userId: null, restoreSettled: false };
  const bo: Viewer = { ...ANA, userId: "bo" };
  const unconfirmed: WalkOwner = { kind: "unconfirmed" };
  const table: [WalkOwner, Viewer, string][] = [
    [guest, GUEST, "offer"], [guest, ANA, "erase"], [guest, starting, "wait"],
    [ana, ANA, "offer"], [ana, bo, "erase"], [ana, GUEST, "erase"], [ana, starting, "wait"], [ana, offline, "offer"],
    [unconfirmed, ANA, "offer"], [unconfirmed, GUEST, "erase"], [unconfirmed, offline, "offer"],
    [ana, { status: "unknown", userId: null, restoreSettled: false }, "wait"],
  ];
  for (const [owner, viewer, expected] of table) {
    assert.equal(draftVerdict(owner, viewer), expected, `${JSON.stringify(owner)} for ${JSON.stringify(viewer)}`);
  }
  assert.deepEqual(walkOwner(ANA), ana);
  assert.deepEqual(walkOwner(GUEST), guest);
  assert.deepEqual(walkOwner(offline), unconfirmed);
});

test("sign-out and reset delete the copy, and a write that comes late cannot bring it back", async () => {
  const w = walk();
  w.go(600);
  const scope = captureVerificationScope(null);
  const session = w.endedNow();
  void saveWalkDraft({ session, finished: false, owner: ana, scope, now: w.now() });
  await clearPendingQueue();
  assert.equal(disk, null);
  await saveWalkDraft({ session, finished: false, owner: ana, scope, now: w.now() });
  assert.equal(disk, null);
});

test("a deletion that fails is reported to whoever asked for it", async () => {
  const w = walk();
  w.go(600);
  await w.keep();
  failing.remove = true;
  await assert.rejects(clearPendingQueue(), /locked/);
});

test("a write that fails neither stops the walk nor loses the previous copy", async () => {
  const w = walk();
  w.go(600);
  await w.keep();
  const before = disk;
  failing.write = true;
  w.go(60);
  await w.keep();
  assert.equal(disk, before);
  assert.ok(await loadWalkDraft(GUEST, { now: w.now() }));
});

test("the account in charge changing mid-walk ends the walk's right to be written", async () => {
  setVerificationAccount("ana");
  const w = walk();
  w.go(600);
  const scope = captureVerificationScope(null);
  setVerificationAccount("bo");
  await saveWalkDraft({ session: w.endedNow(), finished: false, owner: ana, scope, now: w.now() });
  assert.equal(disk, null);
});

/* ── the real sign-in store ───────────────────────────────────────────────── */

test("starting the app as a guest keeps the guest's walk; it does not keep an account's", async () => {
  const { useAuthStore } = await import("../../store/useAuthStore");
  const client = { restoreSession: async () => ({ kind: "no-session" }) };
  for (const [owner, stays] of [[guest, true], [ana, false], [{ kind: "unconfirmed" }, false]] as [WalkOwner, boolean][]) {
    const w = walk();
    w.go(600);
    await w.keep(owner);
    appClosed();
    useAuthStore.setState({ client: client as never, status: "unknown", operation: "idle", lastRestore: null, user: null });
    await useAuthStore.getState().retryRestore();
    const auth = useAuthStore.getState();
    assert.equal(auth.status, "signedOut");
    const found = await loadWalkDraft({ status: auth.status, userId: null, restoreSettled: true }, { now: w.now() });
    assert.equal(found !== null, stays, JSON.stringify(owner));
    assert.equal(disk !== null, stays);
    await eraseWalkDraft();
  }
});

test("signing in keeps the walk of that same account and deletes everyone else's", async () => {
  const { useAuthStore } = await import("../../store/useAuthStore");
  const { IdentityApiClient } = await import("../identityApi");
  const { createSecureSessionStore } = await import("../../lib/secureSession");
  const { createTestSecureBackend } = await import("../../lib/secureSession.testBackend");
  const later = new Date(Date.now() + 3_600_000).toISOString();
  const user = { id: "ana", status: "active", createdAt: later };
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string) => ({ ok: true, status: 200, json: async () =>
    String(input).endsWith("/identity/me") ? { user, session: {}, identities: [] }
      : String(input).endsWith("/identity/wallets") ? { wallets: [] }
        : { user, session: { accessToken: "a", refreshToken: "r", accessTokenExpiresAt: later, refreshTokenExpiresAt: later } },
  })) as unknown as typeof fetch;
  try {
    for (const [owner, stays] of [[ana, true], [guest, false], [{ kind: "account", userId: "bo" }, false],
      [{ kind: "unconfirmed" }, false]] as [WalkOwner, boolean][]) {
      const w = walk();
      w.go(600);
      await w.keep(owner);
      appClosed();
      useAuthStore.setState({ status: "unknown", operation: "idle", lastRestore: "unavailable", user: null,
        client: new IdentityApiClient({ baseUrl: "https://identity.test", store: createSecureSessionStore(createTestSecureBackend()) }) });
      assert.equal(await useAuthStore.getState().completeEmailOtp("a@example.test", "123456"), true);
      assert.equal(useAuthStore.getState().status, "signedIn");
      const found = await loadWalkDraft(ANA, { now: w.now() });
      assert.equal(found !== null, stays, JSON.stringify(owner));
      assert.equal(disk !== null, stays);
      await clearPendingQueue();
    }
  } finally { globalThis.fetch = realFetch; }
});

test("one failed read does not cost a good walk", async () => {
  const w = walk();
  w.go(600);
  await w.keep();
  let failures = 3;
  installWalkDraftFile({ ...memoryFile(), read: async () => { if (failures-- > 0) throw new Error("io"); return disk; } });
  assert.equal(await loadWalkDraft(GUEST, { now: w.now() }), null);
  await clearPendingQueue("found_signed_out"); // a guest's start, also unable to read
  assert.ok(disk);
  const kept = disk;
  await clearPendingQueue({ signedInAs: "bo" }); // whose walk it is cannot be read, so bo must never see it
  assert.equal(disk, null);
  disk = kept; appClosed();
  assert.ok(await loadWalkDraft(GUEST, { now: w.now() }));
});

test("the age limit is applied without anyone opening Today", async () => {
  const w = walk();
  w.go(600);
  await w.keep();
  appClosed();
  await sweepWalkDraft(w.now() + 1000);
  assert.ok(disk, "a fresh copy stays");
  await sweepWalkDraft(w.now() + MAX_DRAFT_AGE_MS + 1);
  assert.equal(disk, null);
});

test("signing out through the store deletes a guest-owned copy too", async () => {
  const { useAuthStore } = await import("../../store/useAuthStore");
  const w = walk();
  w.go(600);
  await w.keep(guest);
  useAuthStore.setState({ client: { signOut: async () => {} } as never, status: "signedIn", user: { id: "ana" } as never });
  await useAuthStore.getState().signOut();
  assert.equal(disk, null);
});

/* ── the stored text ──────────────────────────────────────────────────────── */

function sample(): WalkDraft {
  const w = walk();
  w.go(600);
  return { owner: ana, storedAt: w.now(), finished: false, session: w.endedNow() };
}

test("the stored shape is a closed list with no credential, score or place in it", () => {
  const raw = JSON.parse(serializeWalkDraft({ ...sample(), token: "x" } as WalkDraft)) as Record<string, unknown>;
  assert.deepEqual(Object.keys(raw).sort(), ["clientSessionId", "distanceM", "evidenceStatus", "finished", "gaps",
    "owner", "points", "session", "steps", "storedAt", "version"]);
});

test("mock-location and route-break marks survive, so closing the app hides nothing", () => {
  const draft = sample();
  draft.session.points[3] = { ...draft.session.points[3]!, mocked: true, breakBefore: true };
  draft.session.points[4] = { ...draft.session.points[4]!, accuracy: null, speed: null };
  const back = parseWalkDraft(serializeWalkDraft(draft))!;
  assert.equal(back.session.points[3]!.mocked, true);
  assert.equal(back.session.points[3]!.breakBefore, true);
  assert.equal(back.session.points[4]!.accuracy, null);
});

test("a damaged copy is dropped whole, never repaired", async () => {
  const good = serializeWalkDraft(sample());
  assert.ok(parseWalkDraft(good));
  const edit = (change: (raw: any) => void) => { const raw = JSON.parse(good); change(raw); return JSON.stringify(raw); };
  const bad: Record<string, string> = {
    empty: "", "not JSON": "{", "cut off in the middle": good.slice(0, good.length / 2), null: "null", list: "[]",
    "another version": edit((r) => { r.version = 2; }),
    "no owner": edit((r) => { delete r.owner; }),
    "account without an id": edit((r) => { r.owner = { kind: "account" }; }),
    "bad id": edit((r) => { r.clientSessionId = "a b"; }),
    "no session": edit((r) => { delete r.session; }),
    "ends before it starts": edit((r) => { r.session.finishedAt = r.session.startedAt - 1; }),
    "latitude out of range": edit((r) => { r.points[2][0] = 91; }),
    "text as a coordinate": edit((r) => { r.points[2][1] = "-140"; }),
    "time going backwards": edit((r) => { r.points[2][2] = r.points[1][2]; }),
    "unknown point mark": edit((r) => { r.points[2][5] = 4; }),
    "negative distance": edit((r) => { r.distanceM = -1; }),
    "impossible steps": edit((r) => { r.steps = 1e9; }),
    "gap ending before it starts": edit((r) => { r.gaps = [[5, 4]]; }),
    "no route": edit((r) => { r.points = []; }),
  };
  for (const [name, text] of Object.entries(bad)) {
    assert.equal(parseWalkDraft(text), null, name);
    disk = text;
    installWalkDraftFile(memoryFile());
    assert.equal(await loadWalkDraft(ANA, { now: START }), null, name);
    assert.ok(!disk, `${name}: a damaged route must not stay on the phone`);
  }
});

/* ── the real file code, on a real folder ─────────────────────────────────── */

test("closed in the middle of writing: the previous copy is still whole", async () => {
  const folder = mkdtempSync(join(tmpdir(), "walk-"));
  const uri = (u: string) => u.replace("file://", "");
  let dieDuringWrite = false;
  const require = createRequire(process.cwd() + "/package.json");
  const key = require.resolve("expo-file-system/legacy");
  const previous = require.cache[key];
  require.cache[key] = { exports: {
    documentDirectory: `file://${folder}/`,
    getInfoAsync: async (u: string) => ({ exists: existsSync(uri(u)) }),
    readAsStringAsync: async (u: string) => readFileSync(uri(u), "utf8"),
    writeAsStringAsync: async (u: string, text: string) => {
      if (dieDuringWrite) { writeFileSync(uri(u), text.slice(0, text.length / 2)); await new Promise(() => {}); }
      writeFileSync(uri(u), text);
    },
    moveAsync: async ({ from, to }: { from: string; to: string }) => renameSync(uri(from), uri(to)),
    deleteAsync: async (u: string) => rmSync(uri(u), { force: true }),
  } } as NodeModule;
  try {
    const { installWalkDraftStorage } = await import("../walkDraftFile");
    installWalkDraftStorage();
    const w = walk();
    w.go(600);
    await w.keep();
    /* Straight to the file: a write that never ends would hold the store's
       queue, exactly as it does in an app that is being closed. */
    const { writeAsStringAsync } = require("expo-file-system/legacy");
    dieDuringWrite = true;
    void writeAsStringAsync(`file://${folder}/unfinished-walk.next.json`, serializeWalkDraft(sample()));
    dieDuringWrite = false;

    installWalkDraftStorage();
    const found = await loadWalkDraft(GUEST, { now: w.now() });
    assert.equal(found?.session.durationMs, 600_000);
    /* iOS removes the old copy before moving the new one into place. */
    writeFileSync(join(folder, "unfinished-walk.next.json"), readFileSync(join(folder, "unfinished-walk.json")));
    rmSync(join(folder, "unfinished-walk.json"));
    installWalkDraftStorage();
    assert.ok(await loadWalkDraft(GUEST, { now: w.now() }), "only the new copy is left, so it is read");
    writeFileSync(join(folder, "unfinished-walk.json"), "{}");
    await eraseWalkDraft();
    assert.equal(existsSync(join(folder, "unfinished-walk.json")), false);
    assert.equal(existsSync(join(folder, "unfinished-walk.next.json")), false, "the half-written copy goes too");
  } finally {
    if (previous) require.cache[key] = previous; else delete require.cache[key];
    rmSync(folder, { recursive: true, force: true });
  }
});

/* ── the screens ──────────────────────────────────────────────────────────── */

const code = (...path: string[]) => readFileSync(join(process.cwd(), ...path), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/.*$/gm, "$1 ");

test("the live screen writes on a timer, at Pause, on leaving and at Finish, and Discard deletes", () => {
  const screen = code("app", "move", "session.tsx");
  assert.match(screen, /setInterval\(keepDraft, DRAFT_INTERVAL_MS\)/);
  assert.match(screen, /next\.lifecycle\.state === "paused"\) keepDraft\(\);[\s\S]*?apply\(next\.lifecycle\)/);
  assert.match(screen, /keepDraft\(\);\s*backgroundedAtRef\.current = at;/, "written before the away time starts");
  assert.match(screen, /finished: true[\s\S]*?setLastSession\(session\);\s*router\.replace/);
  assert.match(screen, /void discardWalkDraft\(id\);\s*apply\(idleLifecycle\(\)\);/);
  assert.match(code("app", "move", "summary.tsx"), /void discardWalkDraft\(session\.clientSessionId\);/);
});

test("the offer lives on Today and Start Move only, never over a walk or a result", () => {
  for (const file of [["app", "(tabs)", "index.tsx"], ["app", "move", "index.tsx"]]) {
    assert.match(code(...file), /<UnfinishedWalkCard \/>/);
  }
  for (const file of [["app", "_layout.tsx"], ["app", "move", "session.tsx"], ["app", "move", "summary.tsx"], ["app", "move", "captured.tsx"]]) {
    assert.ok(!code(...file).includes("UnfinishedWalkCard"), file.join("/"));
  }
  /* With today's save used up, the summary could only throw the walk away. */
  assert.match(code("src", "components", "UnfinishedWalkCard.tsx"), /\{savedToday \? \([\s\S]*?\) : \(\s*<Button label="View and save"/);
  assert.ok(!/Alert\.alert/.test(code("src", "hooks", "useUnfinishedWalk.ts")), "nothing opens by itself");
});

test("the copy is never logged or measured", () => {
  for (const file of ["src/lib/walkDraft.ts", "src/lib/finishedSession.ts", "src/services/walkDraftStore.ts",
    "src/services/walkDraftFile.ts", "src/hooks/useUnfinishedWalk.ts", "src/components/UnfinishedWalkCard.tsx"]) {
    assert.ok(!/\bconsole\s*\.|\banalytics\b|\bSentry\b/i.test(code(file)), file);
  }
});
