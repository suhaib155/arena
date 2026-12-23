/**
 * MR-C item 4: local Save banks estimated, reversible XP; only an
 * authoritative server verdict banks verified XP, once per session.
 * SYNTHETIC: session ids and verdicts are made up; no network.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import { transpileModule, ModuleKind, ScriptTarget } from "typescript";
import type { Quest } from "../../types";
import type { VerifiedMovementRecord } from "../../lib/verifiedMovement";
import { movementXpStatus, recordEstimate, settle } from "../../lib/movementXp";
import { clearLastSession, getLastSession, markSessionSaved, savedResultOf, sessionXp, setLastSession } from "../../services/moveSession";
import { SESSION_QUEST_ID } from "../../lib/sessionQuest";
import { addWalkXp, sessionXpLeft } from "../../lib/sessionXpDay";
import { newCapturedZone } from "../../lib/zones";

async function loadStore() {
  const root = resolve(__dirname, "../..");
  const filename = resolve(root, "store/useGameStore.ts");
  const require = createRequire(filename);
  let stored: string | null = null;
  const storage = { getItem: () => stored, setItem: (_k: string, v: string) => { stored = v; }, removeItem: () => { stored = null; } };
  const module = { exports: {} as typeof import("../useGameStore") };
  const source = transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  runInNewContext(source, {
    module, exports: module.exports, console, Date,
    require: (id: string) => {
      if (id === "@react-native-async-storage/async-storage") return storage;
      if (id === "@/services/verificationQueue") return { discardPendingVerifications: async () => undefined };
      return require(id.startsWith("@/") ? resolve(root, id.slice(2)) : id);
    },
  }, { filename });
  await module.exports.useGameStore.persist.rehydrate();
  return module.exports.useGameStore;
}

const sessionQuest = (xp: number): Quest => ({
  id: SESSION_QUEST_ID, title: "Movement Session", summary: "", description: "", category: "Cardio",
  difficulty: "Medium", durationSeconds: 120, xpReward: xp, icon: "navigate", instructions: [],
});
const verdict = (id: string, over: Partial<VerifiedMovementRecord>): VerifiedMovementRecord => ({
  clientSessionId: id, status: "verified", verifiedDistanceMeters: 300, verifiedDurationSeconds: 240,
  traversedHexCount: 1, rejectionReasons: [], recordedAt: "2026-10-22T09:10:00.000Z", ...over,
});

test("Save banks an estimate; a rejected verdict takes it back exactly once", async () => {
  const store = await loadStore();
  const outcome = store.getState().completeQuest(sessionQuest(53));
  store.getState().recordMovementXpEstimate("mv-synthetic-s03", outcome.xpGained, true);
  assert.equal(store.getState().totalXp, 53);
  const rejected = verdict("mv-synthetic-s03", { status: "rejected", verifiedDistanceMeters: null,
    verifiedDurationSeconds: null, rejectionReasons: ["Route measurement quality needs review"] });
  store.getState().recordMovementVerification(rejected);
  store.getState().settleMovementXp(rejected);
  store.getState().settleMovementXp(rejected); // duplicate response / retry
  const s = store.getState();
  assert.equal(s.totalXp, 0);
  assert.equal(s.verifiedXp, 0);
  assert.equal(movementXpStatus(s.movementXp[0]!), "not_eligible");
  assert.equal(s.history.length, 1, "the session stays saved");
});

test("a verified verdict banks verified XP once, capped by the server's measurement", async () => {
  const store = await loadStore();
  store.getState().completeQuest(sessionQuest(191));
  store.getState().recordMovementXpEstimate("mv-synthetic-c02", 191, true);
  store.getState().recordMovementXpEstimate("mv-synthetic-c02", 191, true); // re-save cannot double
  const v = verdict("mv-synthetic-c02", { verifiedDistanceMeters: 150, verifiedDurationSeconds: 110 });
  for (let i = 0; i < 3; i++) store.getState().settleMovementXp(v);
  const s = store.getState();
  const server = sessionXp(150, 110_000);
  assert.equal(s.verifiedXp, server);
  assert.equal(s.totalXp, server, "the provisional excess is taken back");
  assert.equal(s.movementXp.length, 1);
  assert.equal(movementXpStatus(s.movementXp[0]!), "verified");
});

test("no verdict: the estimate stands as Pending verification or Saved locally", () => {
  const pending = recordEstimate([], { clientSessionId: "mv-a", estimatedXp: 30, submitted: true, savedAt: "x" })[0]!;
  const local = recordEstimate([], { clientSessionId: "mv-b", estimatedXp: 30, submitted: false, savedAt: "x" })[0]!;
  assert.equal(movementXpStatus(pending), "pending_verification");
  assert.equal(movementXpStatus(pending, { kind: "pending", reason: "offline" }), "pending_verification");
  assert.equal(movementXpStatus(local), "saved_locally");
  assert.equal(movementXpStatus(local, { kind: "rejected", reasons: [] }), "not_eligible");
  /* A verdict for another session settles nothing. */
  const other = settle([pending], verdict("mv-z", {}), sessionXp);
  assert.deepEqual([other.totalXpDelta, other.verifiedXpDelta], [0, 0]);
});

test("Save and retry both settle estimated XP; the store ledger is reset-clearing", () => {
  const root = resolve(__dirname, "../../..");
  const summary = readFileSync(resolve(root, "app/move/summary.tsx"), "utf8");
  const retry = readFileSync(resolve(root, "src/hooks/useVerificationRetry.ts"), "utf8");
  assert.match(summary, /recordMovementXpEstimate\(session\.clientSessionId, outcome\.xpGained,/);
  assert.match(summary, /settleMovementXp\(record\)/);
  assert.match(retry, /settleMovementXp\(record\)/);
  const store = readFileSync(resolve(root, "src/store/useGameStore.ts"), "utf8");
  const reset = store.slice(store.indexOf("reset: () =>"));
  assert.match(reset, /movementXp: \[\],\s*walkXpDay: null,\s*verifiedXp: 0,/);
});

/* ── more than one walk a day ─────────────────────────────────────────────── */

type Store = Awaited<ReturnType<typeof loadStore>>;
const walkAndSave = (store: Store, id: string, xp: number) => {
  const outcome = store.getState().completeQuest(sessionQuest(xp), id);
  store.getState().recordMovementXpEstimate(id, outcome.xpGained, true);
  return outcome;
};

test("every walk earns until the day's 300 XP, and the streak moves once", async () => {
  const store = await loadStore();
  assert.equal(walkAndSave(store, "w1", 60).xpGained, 60);
  const second = walkAndSave(store, "w2", 200);
  assert.equal(second.xpGained, 200, "a short first walk does not use up the day");
  assert.equal(second.streakIncreased, false);
  assert.equal(walkAndSave(store, "w3", 200).xpGained, 40, "only what is left");
  assert.equal(walkAndSave(store, "w4", 200).xpGained, 0);
  const s = store.getState();
  assert.equal(s.totalXp, 300);
  assert.equal(s.streak, 1);
  assert.equal(s.history.length, 4, "every walk is kept");
  assert.equal(s.completedQuestIds.length, 1);
});

test("one walk is counted once, even when it is saved again after the app closed", async () => {
  const store = await loadStore();
  walkAndSave(store, "w1", 60);
  const again = walkAndSave(store, "w1", 60);
  assert.equal(again.alreadyAwarded, true);
  assert.equal(store.getState().totalXp, 60);
  assert.equal(store.getState().history.length, 1);
});

test("a walk the server refused does not use up the day", async () => {
  const store = await loadStore();
  walkAndSave(store, "w1", 300);
  assert.equal(sessionXpLeft(store.getState().walkXpDay), 0);
  store.getState().settleMovementXp(verdict("w1", { status: "rejected", verifiedDistanceMeters: null, verifiedDurationSeconds: null }));
  assert.equal(walkAndSave(store, "w2", 200).xpGained, 200);
  assert.equal(store.getState().totalXp, 200);
});

test("many saves in one day never reopen the limit", async () => {
  const store = await loadStore();
  for (let i = 0; i < 70; i++) walkAndSave(store, `w${i}`, 300);
  assert.equal(store.getState().totalXp, 300);
});

test("a walk saved after the limit is still known to be saved", async () => {
  const store = await loadStore();
  walkAndSave(store, "w1", 300);
  walkAndSave(store, "w2", 60);
  assert.equal(walkAndSave(store, "w2", 60).alreadyAwarded, true);
  assert.equal(store.getState().history.length, 2);
});

test("a saved walk opened again for review is still saved, and the next walk is not", () => {
  const walk = (id: string) => ({ clientSessionId: id, mode: "gps", points: [], distanceM: 400, durationMs: 300_000, finishedAt: 1 }) as never;
  setLastSession(walk("w1"));
  assert.equal(savedResultOf(getLastSession()), null);
  markSessionSaved(getLastSession()!, { xpBanked: 40, outcome: "captured", defendedCount: 0 });
  assert.equal(savedResultOf(getLastSession())?.outcome, "captured", "as the summary asks when it opens again");
  const summary = readFileSync(resolve(__dirname, "../../../app/move/summary.tsx"), "utf8");
  assert.match(summary, /useState<SavedResult \| null>\(\(\) => savedResultOf\(session\)\)/);
  assert.ok(summary.indexOf("markSessionSaved(session") < summary.indexOf("router.replace({"), "marked before leaving for the celebration");
  setLastSession(walk("w2"));
  assert.equal(savedResultOf(getLastSession()), null);
  clearLastSession();
});

test("a damaged day count is read as an empty one", () => {
  for (const earned of [undefined, "100", Number.NaN]) {
    const damaged = { day: "2026-12-23", earned } as never;
    assert.equal(sessionXpLeft(damaged, "2026-12-23"), 300);
    assert.equal(addWalkXp(damaged, "2026-12-23", 60).earned, 60);
  }
});

test("a new day starts from the full limit, and timed quests do not touch it", async () => {
  const evening = addWalkXp(null, "2026-12-22", 300);
  assert.equal(sessionXpLeft(evening, "2026-12-22"), 0);
  assert.equal(sessionXpLeft(evening, "2026-12-23"), 300);
  assert.equal(sessionXpLeft(addWalkXp(evening, "2026-12-23", 100), "2026-12-23"), 200);
  const store = await loadStore();
  walkAndSave(store, "w1", 40);
  store.setState({ walkXpDay: { day: "2020-01-01", earned: 300 } });
  assert.equal(walkAndSave(store, "w2", 200).xpGained, 200);
});

test("a second walk can capture a new place, and strengthens each place once a day", async () => {
  const store = await loadStore();
  const place = (id: string) => newCapturedZone({ id, name: id } as never, false);
  assert.equal(store.getState().captureZone(place("a")).captured, true);
  assert.equal(store.getState().captureZone(place("b")).captured, true);
  assert.equal(store.getState().defendZones(["a", "b"]), 0, "captured today");
  const lastDefendedAt = new Date(Date.now() - 86_400_000).toISOString();
  for (const id of ["c", "d"]) store.getState().captureZone({ ...place(id), lastDefendedAt });
  assert.equal(store.getState().defendZones(["c"]), 1);
  assert.equal(store.getState().defendZones(["a", "c", "d"]), 1, "only the one not yet strengthened");
  assert.equal(store.getState().timesDefended, 2);
});

test("the summary offers Save for every walk and lets the store keep the limits", () => {
  const summary = readFileSync(resolve(__dirname, "../../../app/move/summary.tsx"), "utf8");
  assert.match(summary, /if \(!saveable \|\| saved \|\| savingRef\.current \|\| savedResultOf\(session\)\) return;/);
  assert.match(summary, /const showFooterSave = saveable && !saved;/);
  assert.match(summary, /completeQuest\(sessionQuest, session\.clientSessionId\)/);
});
