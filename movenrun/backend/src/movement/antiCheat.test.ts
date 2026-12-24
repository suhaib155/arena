/**
 * Anti-cheat: what is refused, what is only flagged, and what must pass.
 *
 * SYNTHETIC / NOT LIVE. Honest runs come from the seeded walk generator (real
 * on-foot capture rule, real GPS-like error). Faked runs are built the way a
 * cheater would build them: a car or bike ride, a mock location app, a route
 * drawn by joining two points with perfectly spaced fixes, laps copied inside
 * one run, and a recorded file uploaded again with new timestamps.
 *
 * The methods follow the research report's list for MovenRun: speed limits per
 * activity, location jumps, too-perfect tracks, and never counting distance
 * across a dropped signal.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import express from "express";

import { GpsService } from "../services/gps.service.js";
import { HexService } from "../services/hex.service.js";
import {
  ANTI_CHEAT_REJECTIONS,
  assessMovement,
  maxWindowAverage,
  routeFingerprint,
  stepsCannotExplainDistance,
  SUSTAINED_SPEED_LIMITS,
} from "./domain/antiCheat.js";
import type { ObservedPoint } from "./domain/types.js";
import { verifyMovement, type VerifyMovementDeps } from "./domain/verification.js";
import { detectMovementAnomalies } from "./http/productionRouter.js";
import { createMovementRouter } from "./http/router.js";
import { MAX_SESSION_STEPS, submitMovementSchema } from "./http/validation.js";
import { InMemoryMovementVerificationRepository } from "./repositories/interfaces.js";
import { MovementVerificationService } from "./services/movementVerification.service.js";
import { captureWalk, line, observationOf, type WalkScenario } from "./testing/syntheticWalks.js";

const EPOCH = Date.UTC(2026, 10, 3, 6, 30, 0);
const NOW = EPOCH + 6 * 60 * 60_000;
const gps = new GpsService();
const hex = new HexService();
const deps: VerifyMovementDeps = {
  now: () => NOW,
  detectAnomalies: (observation) => detectMovementAnomalies(gps, observation),
  calculateDistance: (points) => gps.calculateDistance(points as never),
  traversedHexIds: (points) => hex.getHexIdsForPoints(points),
};

const warm = { kind: "still" as const, seconds: 15 };
const scenario = (seed: number, over: Partial<WalkScenario>): WalkScenario =>
  ({ seed, epochMs: EPOCH, legs: [], accuracyM: 8, sigmaM: 3, ...over });

/** Real phones report an accuracy that wanders a little fix to fix. */
function capture(s: WalkScenario) {
  const walk = captureWalk({ accuracyJitterM: 4, ...s });
  return { points: walk.accepted, session: walk.session };
}

function check(s: WalkScenario) {
  const { points, session } = capture(s);
  return verifyMovement(observationOf(points, session), deps);
}

/* A perfect drawn line: joining two points with fixes exactly one second and
   exactly `speed` metres apart, same accuracy every time, no GPS error. */
function drawnRoute(seconds: number, speed: number, startMs = EPOCH, latStart = 0.25): ObservedPoint[] {
  const out: ObservedPoint[] = [];
  for (let s = 0; s <= seconds; s++) {
    out.push({
      lat: latStart + (s * speed) / 111_320,
      lng: -25,
      accuracy: 5,
      timestamp: startMs + s * 1000,
    });
  }
  return out;
}

function service(repository = new InMemoryMovementVerificationRepository()) {
  let n = 0;
  return {
    repository,
    service: new MovementVerificationService({ ...deps, repository, generateId: () => `mv-ac-${++n}` }),
  };
}

/* ── honest runs pass cleanly ─────────────────────────────────────────────── */

const HONEST: [string, WalkScenario][] = [
  ["a steady walk", scenario(301, { legs: [warm, { kind: "move", path: line(900), speedMps: 1.4 }] })],
  ["an easy jog", scenario(302, { legs: [warm, { kind: "move", path: line(2400), speedMps: 3.0 }] })],
  ["a fast run", scenario(303, { legs: [warm, { kind: "move", path: line(3000), speedMps: 4.6 }] })],
  ["a walk with a stop at a crossing", scenario(304, {
    legs: [warm, { kind: "move", path: line(500), speedMps: 1.4 }, { kind: "still", seconds: 40 },
      { kind: "move", path: [[0, 0], [0, 400]], speedMps: 1.5 }],
  })],
  ["a run with a pause", scenario(305, {
    legs: [warm, { kind: "move", path: line(1200), speedMps: 3.2 }, { kind: "still", seconds: 90 },
      { kind: "move", path: [[0, 0], [0, 900]], speedMps: 3.2 }],
    pauses: [[400, 500]],
  })],
];

for (const [name, s] of HONEST) {
  test(`honest: ${name} is verified with no flags`, () => {
    const result = check(s);
    assert.equal(result.status, "verified", result.rejectionReasons.join("; "));
    assert.deepEqual(result.riskFlags, []);
    assert.ok(result.routeFingerprint, "a stored run carries its fingerprint");
  });
}

/* ── vehicles ─────────────────────────────────────────────────────────────── */

test("a car crawling at 35 km/h for ten minutes is refused for pace", () => {
  /* 9.7 m/s passes the per-fix 12 m/s gate the app applies, so the old rules
     let it through. Ten minutes at that pace is faster than the 3000 m world
     record. */
  const result = check(scenario(310, { legs: [warm, { kind: "move", path: line(5800), speedMps: 9.7 }] }));
  assert.equal(result.status, "rejected");
  assert.ok(result.rejectionReasons.includes(ANTI_CHEAT_REJECTIONS.sustainedSpeed));
  assert.deepEqual(result.traversedHexIds, [], "a refused run claims no cells");
});

test("a bike at 20 km/h is flagged, not refused: GPS alone cannot tell it from a fast runner", () => {
  /* 5.6 m/s is inside every refusal limit (an elite runner can hold it), so
     the run stays verified with a flag and lower confidence. That is the
     honest limit of GPS alone. */
  const result = check(scenario(311, { legs: [warm, { kind: "move", path: line(6700), speedMps: 5.6 }] }));
  assert.equal(result.status, "verified");
  assert.ok(result.riskFlags.includes("fast_for_on_foot"));
  assert.ok((result.confidence ?? 1) < 0.95, "a flagged run carries lower confidence");
});

test("a short sprint at real top speed is not refused", () => {
  /* Twenty seconds at 9.5 m/s is a hard but human sprint. The 30 second
     window limit is 10.5 m/s. */
  const result = check(scenario(312, {
    legs: [warm, { kind: "move", path: line(300), speedMps: 1.4 }, { kind: "move", path: [[0, 0], [190, 0]], speedMps: 9.5 },
      { kind: "move", path: [[0, 0], [300, 0]], speedMps: 1.4 }],
  }));
  assert.equal(result.status, "verified", result.rejectionReasons.join("; "));
  assert.ok(!result.rejectionReasons.includes(ANTI_CHEAT_REJECTIONS.sustainedSpeed));
});

test("a car ride hidden in a dropped signal earns nothing, is flagged, and does not refuse the walk", () => {
  /* Research method 5: never give credit for a dropped signal. The gap is
     already excluded from distance, so the pace windows measure only the
     observed walking either side, and the jump itself is flagged. */
  const fixes: ObservedPoint[] = [];
  for (let s = 0; s <= 60; s++) fixes.push({ lat: 0.25 + (s * 1.4) / 111_320, lng: -25 + s * 1e-7, accuracy: 8 + (s % 4), timestamp: EPOCH + s * 1000 });
  const last = fixes[fixes.length - 1]!;
  // 6 minutes later, 3.5 km further on (9.7 m/s) with no fixes in between.
  for (let s = 0; s <= 60; s++) {
    fixes.push({ lat: last.lat + (3500 + s * 1.4) / 111_320, lng: -25 + s * 1e-7, accuracy: 8 + (s % 4), timestamp: last.timestamp + 360_000 + s * 1000 });
  }
  const assessment = assessMovement(observationOf(fixes));
  assert.deepEqual(assessment.rejections, []);
  assert.ok(assessment.flags.includes("jump_across_break"), assessment.flags.join(","));
  const result = verifyMovement(observationOf(fixes), deps);
  assert.ok((result.distanceMeters ?? 0) < 400, `credited ${result.distanceMeters} m`);
});

test("speed limits sit just above world record paces", () => {
  const limits = SUSTAINED_SPEED_LIMITS.onFoot;
  const at = (seconds: number) => limits.find((l) => l.windowSeconds === seconds)!.maxAverageMps;
  assert.ok(at(600) > 3000 / 440, "faster than the 3000 m record pace is allowed for 10 minutes");
  assert.ok(at(3600) > 21_285 / 3600, "faster than the one hour record is allowed for an hour");
  assert.ok(at(30) < 12.4, "nobody holds Bolt's top speed for 30 seconds");
});

test("maxWindowAverage measures the fastest stretch of the given length", () => {
  const route = drawnRoute(120, 2);
  assert.ok(Math.abs(maxWindowAverage(route, 60) - 2) < 0.01);
  assert.equal(maxWindowAverage(route, 600), 0, "too short for the window");
});

/* ── mock location ────────────────────────────────────────────────────────── */

test("a run where the phone marked any fix as mocked is refused", () => {
  const { points, session } = capture(scenario(320, { legs: [warm, { kind: "move", path: line(600), speedMps: 1.4 }] }));
  points[Math.floor(points.length / 2)] = { ...points[Math.floor(points.length / 2)]!, mocked: true };
  const result = verifyMovement(observationOf(points, session), deps);
  assert.equal(result.status, "rejected");
  assert.ok(result.rejectionReasons.includes(ANTI_CHEAT_REJECTIONS.mockLocation));
});

test("mocked: false and a missing flag are both normal", () => {
  const { points, session } = capture(scenario(321, { legs: [warm, { kind: "move", path: line(600), speedMps: 1.4 }] }));
  const flagged = points.map((p) => ({ ...p, mocked: false }));
  assert.equal(verifyMovement(observationOf(flagged, session), deps).status, "verified");
  assert.equal(verifyMovement(observationOf(points, session), deps).status, "verified");
});

test("the request schema accepts the mocked flag and still rejects unknown fields", () => {
  const body = (extra: Record<string, unknown>) => {
    const points = drawnRoute(60, 1.4).map((p) => ({ ...p, ...extra }));
    return { sessionId: "ac-schema-0001", ...observationOf(points) };
  };
  assert.equal(submitMovementSchema.safeParse(body({ mocked: true })).success, true);
  assert.equal(submitMovementSchema.safeParse(body({ mocked: "yes" })).success, false);
  assert.equal(submitMovementSchema.safeParse(body({ trusted: true })).success, false);
});

/* ── step counter against distance ────────────────────────────────────────── */

/* Honest step counts use ordinary strides: about 0.75 m walking, 1.1 m jogging
   and 1.5 m running fast. A fake location app on a phone that is not moving
   draws a route the step counter barely notices. */
const HONEST_STEPS: [string, WalkScenario, number][] = [
  ["a steady walk", HONEST[0]![1], 1200],
  ["an easy jog", HONEST[1]![1], 2200],
  ["a fast run", HONEST[2]![1], 2000],
  ["a run with a pause", HONEST[4]![1], 1900],
];

for (const [name, s, steps] of HONEST_STEPS) {
  test(`honest with steps: ${name} is verified with no flags`, () => {
    const { points, session } = capture(s);
    const result = verifyMovement({ ...observationOf(points, session), motion: { steps } }, deps);
    assert.equal(result.status, "verified", result.rejectionReasons.join("; "));
    assert.deepEqual(result.riskFlags, []);
  });
}

test("a fake location jog on a phone lying still is flagged for too few steps, not refused", () => {
  const { points, session } = capture(HONEST[1]![1]);
  const result = verifyMovement({ ...observationOf(points, session), motion: { steps: 14 } }, deps);
  assert.equal(result.status, "verified", "a step counter can miss steps, so this alone never refuses");
  assert.deepEqual(result.riskFlags, ["too_few_steps"]);
  assert.ok((result.confidence ?? 1) <= 0.55, "the flag lowers stored confidence a lot");
});

test("no steps at all over a long walk is flagged", () => {
  const { points, session } = capture(HONEST[0]![1]);
  const result = verifyMovement({ ...observationOf(points, session), motion: { steps: 0 } }, deps);
  assert.ok(result.riskFlags.includes("too_few_steps"));
});

test("a short walk is never judged on steps, and no step count means no judgement", () => {
  const short = capture(scenario(330, { legs: [warm, { kind: "move", path: line(300), speedMps: 1.4 }] }));
  const shortResult = verifyMovement({ ...observationOf(short.points, short.session), motion: { steps: 0 } }, deps);
  assert.deepEqual(shortResult.riskFlags, []);
  const long = capture(HONEST[1]![1]);
  assert.deepEqual(verifyMovement(observationOf(long.points, long.session), deps).riskFlags, []);
});

test("the step check sits at 3 metres per step over at least 500 metres", () => {
  const stretch = drawnRoute(600, 1.0); // 600 m of observed ground
  assert.equal(stepsCannotExplainDistance([stretch], { steps: 201 }), false, "just under 3 m per step");
  assert.equal(stepsCannotExplainDistance([stretch], { steps: 199 }), true, "just over 3 m per step");
  assert.equal(stepsCannotExplainDistance([drawnRoute(400, 1.0)], { steps: 0 }), false, "under 500 m");
  assert.equal(stepsCannotExplainDistance([stretch], undefined), false, "no count sent");
});

test("the request schema takes one whole step count and nothing else under motion", () => {
  const body = (motion: unknown) => ({ sessionId: "ac-steps-0001", ...observationOf(drawnRoute(60, 1.4)), motion });
  assert.equal(submitMovementSchema.safeParse(body({ steps: 0 })).success, true);
  assert.equal(submitMovementSchema.safeParse(body({ steps: 1834 })).success, true);
  assert.equal(submitMovementSchema.safeParse(body({ steps: -1 })).success, false);
  assert.equal(submitMovementSchema.safeParse(body({ steps: 12.5 })).success, false);
  assert.equal(submitMovementSchema.safeParse(body({ steps: MAX_SESSION_STEPS + 1 })).success, false);
  assert.equal(submitMovementSchema.safeParse(body({ steps: 10, accelerometer: [1, 2] })).success, false);
  assert.equal(submitMovementSchema.safeParse(body({})).success, false);
  const { motion: _omit, ...withoutMotion } = body(undefined);
  assert.equal(submitMovementSchema.safeParse(withoutMotion).success, true, "older builds send no motion");
});

test("a step count sent to the server reaches the check, and the flag stays server side", async () => {
  const { service: svc, repository } = service();
  const app = express();
  app.use(express.json({ limit: "2mb" }));
  app.use("/movement", createMovementRouter({ service: svc, verifyBearer: async () => ({ userId: "runner-g" }) }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  try {
    const { port } = server.address() as AddressInfo;
    const { points, session } = capture(scenario(331, { legs: [warm, { kind: "move", path: line(2400), speedMps: 3.0 }] }));
    const res = await fetch(`http://127.0.0.1:${port}/movement/verify`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer t" },
      body: JSON.stringify({ sessionId: "ac-motion-route1", ...observationOf(points, session), motion: { steps: 9 } }),
    });
    const text = await res.text();
    assert.equal(res.status, 201, text);
    assert.ok(!/too_few_steps|riskFlags|steps/.test(text), text);
    const stored = await repository.findByUserSession("runner-g", "ac-motion-route1");
    assert.deepEqual(stored?.riskFlags, ["too_few_steps"]);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

/* ── drawn and copied routes ──────────────────────────────────────────────── */

test("a route drawn as a perfect line is flagged on several counts", () => {
  const points = drawnRoute(600, 1.5);
  const result = verifyMovement(observationOf(points), deps);
  assert.equal(result.status, "verified", "walking pace, so not refused");
  for (const flag of ["uniform_speed", "too_straight", "constant_accuracy"]) {
    assert.ok(result.riskFlags.includes(flag), `expected ${flag}, got ${result.riskFlags.join(",")}`);
  }
  assert.ok((result.confidence ?? 1) <= 0.3, "three strong flags leave little confidence");
});

test("a route copied lap after lap inside one run is refused", () => {
  /* A walked loop, then the same fixes pasted twice more with later times.
     Where the paste jumps back to the start the old rules already refuse it;
     the copy check refuses it even when the loop closes neatly. */
  const { points, session } = capture(scenario(330, { legs: [warm, { kind: "move", path: line(400), speedMps: 1.4 }] }));
  const lap = points.slice(10);
  const span = lap[lap.length - 1]!.timestamp - lap[0]!.timestamp + 1000;
  const copied = [...points];
  for (let k = 1; k <= 2; k++) copied.push(...lap.map((p) => ({ ...p, timestamp: p.timestamp + k * span })));
  const assessment = assessMovement(observationOf(copied));
  assert.ok(assessment.rejections.includes(ANTI_CHEAT_REJECTIONS.repeatedPoints));
  const result = verifyMovement(observationOf(copied, { ...session, finishedAt: copied[copied.length - 1]!.timestamp + 1000 }), deps);
  assert.equal(result.status, "rejected");
});

test("coordinates cut to a few decimals are flagged", () => {
  const { points } = capture(scenario(331, { legs: [warm, { kind: "move", path: line(900), speedMps: 1.4 }] }));
  const rounded = points.map((p) => ({ ...p, lat: Number(p.lat.toFixed(4)), lng: Number(p.lng.toFixed(4)) }));
  assert.ok(assessMovement(observationOf(rounded)).flags.includes("rounded_coordinates"));
  assert.ok(!assessMovement(observationOf(points)).flags.includes("rounded_coordinates"), "full precision is normal");
});

/* ── the same route twice ─────────────────────────────────────────────────── */

test("the fingerprint ignores time, and two honest runs on the same street differ", () => {
  const a = capture(scenario(340, { legs: [warm, { kind: "move", path: line(800), speedMps: 1.4 }] })).points;
  const shifted = a.map((p) => ({ ...p, timestamp: p.timestamp + 86_400_000 }));
  const b = capture(scenario(341, { legs: [warm, { kind: "move", path: line(800), speedMps: 1.4 }] })).points;
  assert.equal(routeFingerprint(a), routeFingerprint(shifted));
  assert.notEqual(routeFingerprint(a), routeFingerprint(b));
  assert.equal(routeFingerprint(a.slice(0, 5)), null, "too short to compare");
});

test("a recorded run uploaded again with new times is refused, on any account", async () => {
  const { service: svc, repository } = service();
  const { points, session } = capture(scenario(342, { legs: [warm, { kind: "move", path: line(900), speedMps: 1.4 }] }));
  const first = await svc.submit({ userId: "runner-a", clientSessionId: "ac-replay-0001", observation: observationOf(points, session) });
  assert.equal(first.record.status, "verified");

  /* The same file, uploaded as if recorded the evening before. */
  const day = -12 * 60 * 60_000;
  const later = points.map((p) => ({ ...p, timestamp: p.timestamp + day }));
  const laterSession = { ...session, startedAt: session.startedAt + day, finishedAt: session.finishedAt + day };
  const sameAccount = await svc.submit({ userId: "runner-a", clientSessionId: "ac-replay-0002", observation: observationOf(later, laterSession) });
  assert.equal(sameAccount.record.status, "rejected");
  assert.deepEqual(sameAccount.record.rejectionReasons, [ANTI_CHEAT_REJECTIONS.replayedRoute]);
  assert.deepEqual(sameAccount.record.traversedHexIds, []);

  const otherAccount = await svc.submit({ userId: "runner-b", clientSessionId: "ac-replay-0003", observation: observationOf(later, laterSession) });
  assert.equal(otherAccount.record.status, "rejected");
  assert.deepEqual(otherAccount.record.rejectionReasons, [ANTI_CHEAT_REJECTIONS.replayedRoute]);
  assert.ok(!otherAccount.record.rejectionReasons.join(" ").includes("runner-a"), "never names the other account");

  /* Retrying the original session id is still a retry, not a replay. */
  const retry = await svc.submit({ userId: "runner-a", clientSessionId: "ac-replay-0001", observation: observationOf(points, session) });
  assert.equal(retry.created, false);
  assert.equal(retry.record.status, "verified");
  assert.equal((await repository.listByUser("runner-a", 10)).length, 2);
});

test("a wrongly refused run never blocks a later one", async () => {
  const { service: svc } = service();
  const { points, session } = capture(scenario(343, { legs: [warm, { kind: "move", path: line(700), speedMps: 1.4 }] }));
  const mocked = points.map((p, i) => (i === 3 ? { ...p, mocked: true } : p));
  const refused = await svc.submit({ userId: "runner-c", clientSessionId: "ac-refused-01", observation: observationOf(mocked, session) });
  assert.equal(refused.record.status, "rejected");
  const clean = await svc.submit({ userId: "runner-c", clientSessionId: "ac-refused-02", observation: observationOf(points, session) });
  assert.equal(clean.record.status, "verified", "only verified runs count as an earlier copy");
});

test("two runs on one account at the same time: the second is refused", async () => {
  const { service: svc } = service();
  const a = capture(scenario(350, { legs: [warm, { kind: "move", path: line(900), speedMps: 1.4 }] }));
  const b = capture(scenario(351, { legs: [warm, { kind: "move", path: [[0, 0], [0, 900]], speedMps: 1.4 }] }));
  const first = await svc.submit({ userId: "runner-d", clientSessionId: "ac-overlap-01", observation: observationOf(a.points, a.session) });
  assert.equal(first.record.status, "verified");
  const second = await svc.submit({ userId: "runner-d", clientSessionId: "ac-overlap-02", observation: observationOf(b.points, b.session) });
  assert.equal(second.record.status, "rejected");
  assert.deepEqual(second.record.rejectionReasons, [ANTI_CHEAT_REJECTIONS.overlappingRun]);

  /* Two different people running at the same time is normal. */
  const friend = await svc.submit({ userId: "runner-e", clientSessionId: "ac-overlap-03", observation: observationOf(b.points, b.session) });
  assert.equal(friend.record.status, "verified");
});

test("two overlapping runs uploaded at the same moment: only one is verified", async () => {
  const { service: svc, repository } = service();
  const a = capture(scenario(360, { legs: [warm, { kind: "move", path: line(900), speedMps: 1.4 }] }));
  const b = capture(scenario(361, { legs: [warm, { kind: "move", path: [[0, 0], [0, 900]], speedMps: 1.4 }] }));
  /* Both start together, so both pass the early overlap read before either
     is stored. The recheck inside the store has to catch the second. */
  const [first, second] = await Promise.all([
    svc.submit({ userId: "runner-f", clientSessionId: "ac-race-ov-01", observation: observationOf(a.points, a.session) }),
    svc.submit({ userId: "runner-f", clientSessionId: "ac-race-ov-02", observation: observationOf(b.points, b.session) }),
  ]);
  const statuses = [first.record.status, second.record.status].sort();
  assert.deepEqual(statuses, ["rejected", "verified"]);
  const refused = first.record.status === "rejected" ? first.record : second.record;
  assert.deepEqual(refused.rejectionReasons, [ANTI_CHEAT_REJECTIONS.overlappingRun]);
  assert.deepEqual(refused.traversedHexIds, []);
  assert.equal(refused.distanceMeters, null);
  assert.equal((await repository.listByUser("runner-f", 10)).length, 2, "both sessions are kept, one as a refusal");
});

test("one route uploaded from two accounts at the same moment: only one is verified", async () => {
  const { service: svc } = service();
  const { points, session } = capture(scenario(362, { legs: [warm, { kind: "move", path: line(900), speedMps: 1.4 }] }));
  const [first, second] = await Promise.all([
    svc.submit({ userId: "runner-g", clientSessionId: "ac-race-rp-01", observation: observationOf(points, session) }),
    svc.submit({ userId: "runner-h", clientSessionId: "ac-race-rp-02", observation: observationOf(points, session) }),
  ]);
  const statuses = [first.record.status, second.record.status].sort();
  assert.deepEqual(statuses, ["rejected", "verified"]);
  const refused = first.record.status === "rejected" ? first.record : second.record;
  assert.deepEqual(refused.rejectionReasons, [ANTI_CHEAT_REJECTIONS.replayedRoute]);
  assert.ok(!refused.rejectionReasons.join(" ").includes("runner-"), "never names the other account");
});

test("a same-id retry racing its own first upload still gives one record", async () => {
  const { service: svc, repository } = service();
  const { points, session } = capture(scenario(363, { legs: [warm, { kind: "move", path: line(700), speedMps: 1.4 }] }));
  const [one, two] = await Promise.all([
    svc.submit({ userId: "runner-i", clientSessionId: "ac-race-id-01", observation: observationOf(points, session) }),
    svc.submit({ userId: "runner-i", clientSessionId: "ac-race-id-01", observation: observationOf(points, session) }),
  ]);
  assert.equal(one.record.id, two.record.id);
  assert.equal(one.record.status, "verified");
  assert.deepEqual([one.created, two.created].sort(), [false, true]);
  assert.equal((await repository.listByUser("runner-i", 10)).length, 1);
});

test("flags and the fingerprint are stored but never sent to the app", async () => {
  const { service: svc, repository } = service();
  const app = express();
  app.use(express.json({ limit: "2mb" }));
  app.use("/movement", createMovementRouter({ service: svc, verifyBearer: async () => ({ userId: "runner-f" }) }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  try {
    const { port } = server.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}/movement/verify`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer t" },
      body: JSON.stringify({ sessionId: "ac-stored-001", ...observationOf(drawnRoute(600, 1.5)) }),
    });
    const text = await res.text();
    assert.equal(res.status, 201, text);
    assert.ok(!/riskFlags|routeFingerprint|uniform_speed|confidence/.test(text), text);
    const stored = await repository.findByUserSession("runner-f", "ac-stored-001");
    assert.ok((stored?.riskFlags ?? []).includes("uniform_speed"));
    assert.ok(stored?.routeFingerprint);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
