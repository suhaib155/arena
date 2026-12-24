/** Did the route enclose ground: the rule, the shape it returns and the live watch. */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createLoopWatch, ENCLOSED_LOOP_V2, enclosedLoopRuleProblems, evaluateEnclosedLoop, isBackBesideRoute,
  wouldEncloseAtStart, type LoopFix,
} from "../enclosedLoop";
import { segmentCrossing } from "../geo";

type XY = readonly [number, number];
const ORIGIN = { latitude: -30, longitude: -140 };
const M_LAT = 111_194.93, M_LON = M_LAT * Math.cos((ORIGIN.latitude * Math.PI) / 180);
const T0 = 1_756_000_000_000;
const at = ([x, y]: XY) => ({ latitude: ORIGIN.latitude + y / M_LAT, longitude: ORIGIN.longitude + x / M_LON });

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fixes every `step` metres along the corners at 1.4 m/s, each `noise` metres off at most. */
function walk(corners: readonly XY[], { step = 14, accuracy = 5 as number | null, noise = 0, seed = 1 } = {}): LoopFix[] {
  const random = mulberry(seed);
  const jitter = () => (noise === 0 ? 0 : (random() - 0.5) * 2 * noise);
  const points: XY[] = [corners[0]!];
  for (let i = 1; i < corners.length; i++) {
    const [ax, ay] = corners[i - 1]!, [bx, by] = corners[i]!;
    const parts = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let q = 1; q <= parts; q++) points.push([ax + ((bx - ax) * q) / parts, ay + ((by - ay) * q) / parts]);
  }
  return points.map(([x, y], i) => ({ ...at([x + jitter(), y + jitter()]), timestamp: T0 + i * (step / 1.4) * 1000, accuracy }));
}
const block = (w: number, h: number): XY[] => [[0, 0], [w, 0], [w, h], [0, h], [0, 0]];

const LOOPS: [string, XY[]][] = [
  ["a small block", block(120, 60)],
  ["a block", block(250, 150)],
  ["a block, a little past the start", [...block(250, 150), [40, 0]]],
  ["a block at the end of a street walked twice", [[-200, 0], ...block(250, 150), [-200, 0]]],
  ["a triangle", [[0, 0], [300, 0], [150, 200], [0, 0]]],
  ["three laps", [...block(200, 100), ...block(200, 100).slice(1), ...block(200, 100).slice(1)]],
];
const NOT_LOOPS: [string, XY[]][] = [
  ["there and back on one street", [[0, 0], [600, 0], [600, 1], [0, 1]]],
  ["there and back on the other pavement", [[0, 0], [250, 0], [250, 8], [0, 8]]],
  ["there and back round a corner", [[0, 0], [300, 0], [300, 300], [301, 300], [301, 1], [0, 1]]],
  ["a stroll that ends 140 m away", [[0, 0], [140, 0]]],
  ["pacing", Array.from({ length: 24 }, (_, i): XY => [i % 2 ? 60 : 0, 0])],
  ["three sides of a block", [[0, 0], [400, 0], [400, 300], [0, 300]]],
  ["a one-way walk", [[0, 0], [500, 0], [500, 400]]],
];

test("ordinary loops enclose ground, with and without GPS error", () => {
  for (const [name, corners] of LOOPS) {
    assert.equal(evaluateEnclosedLoop(walk(corners)).enclosed, true, name);
    for (let seed = 1; seed <= 8; seed++) {
      assert.equal(evaluateEnclosedLoop(walk(corners, { noise: 6, seed })).enclosed, true, `${name}, seed ${seed}`);
    }
  }
});

test("routes that enclose nothing stay open, with and without GPS error", () => {
  for (const [name, corners] of NOT_LOOPS) {
    assert.equal(evaluateEnclosedLoop(walk(corners)).enclosed, false, name);
    for (let seed = 1; seed <= 8; seed++) {
      assert.equal(evaluateEnclosedLoop(walk(corners, { noise: 6, seed })).enclosed, false, `${name}, seed ${seed}`);
    }
  }
});

test("standing still while GPS drifts is never a loop", () => {
  const random = mulberry(9);
  let x = 0, y = 0;
  const fixes: LoopFix[] = Array.from({ length: 300 }, (_, i) => {
    x = x * 0.9 + (random() - 0.5) * 16; y = y * 0.9 + (random() - 0.5) * 16;
    return { ...at([x, y]), timestamp: T0 + i * 12_000, accuracy: 8 };
  });
  assert.equal(evaluateEnclosedLoop(fixes).enclosed, false);
});

test("the shape returned is the ground walked around, as one simple ring", () => {
  for (const [name, corners, area] of [["block", block(250, 150), 37_500], ["narrow block", block(120, 60), 7_200],
    ["three laps", LOOPS[5]![1], 20_000]] as const) {
    for (let seed = 1; seed <= 5; seed++) {
      const { loops } = evaluateEnclosedLoop(walk(corners, { noise: 5, seed }));
      assert.equal(loops.length, 1, `${name}: one loop, one shape`);
      const { ring, areaM2 } = loops[0]!;
      assert.ok(Math.abs(areaM2 - area) < area * 0.2, `${name}: ${Math.round(areaM2)} m² for ${area}`);
      const flat = ring.map((p) => ({ x: (p.longitude - ORIGIN.longitude) * M_LON, y: (p.latitude - ORIGIN.latitude) * M_LAT }));
      for (let i = 0; i < flat.length; i++) for (let j = i + 2; j < flat.length; j++) {
        if (i === 0 && j === flat.length - 1) continue;
        assert.equal(segmentCrossing(flat[i]!, flat[i + 1]!, flat[j]!, flat[(j + 1) % flat.length]!), null, `${name}: the shape crosses itself`);
      }
    }
  }
});

test("a loop is never closed across a gap, a pause or a jump", () => {
  const fixes = walk(block(250, 150));
  const middle = Math.floor(fixes.length / 2);
  assert.equal(evaluateEnclosedLoop(fixes.map((f, i) => (i === middle ? { ...f, breakBefore: true } : f))).enclosed, false);
  const pause = [{ startedAt: fixes[middle]!.timestamp + 1, endedAt: fixes[middle + 1]!.timestamp - 1 }];
  assert.equal(evaluateEnclosedLoop(fixes, pause).enclosed, false);
  assert.equal(evaluateEnclosedLoop(fixes.filter((_, i) => i < middle - 6 || i > middle + 6)).enclosed, false, "180 m were not seen");
});

test("weak GPS is named as the reason only when the route did come back", () => {
  const square = walk(block(70, 70), { accuracy: 30 });
  const seen = evaluateEnclosedLoop(square);
  assert.equal(seen.enclosed, false);
  assert.equal(seen.weakSignal, true);
  assert.equal(evaluateEnclosedLoop(walk(block(70, 70))).enclosed, true, "the same square with good GPS");
  assert.equal(evaluateEnclosedLoop(walk([[0, 0], [500, 0], [500, 400]], { accuracy: 30 })).weakSignal, false);
});

test("the live watch closes a loop once and agrees with the finished route", () => {
  for (const [name, corners] of [...LOOPS, ...NOT_LOOPS]) {
    const fixes = walk(corners, { noise: 4 });
    const watch = createLoopWatch();
    let closed = 0;
    for (let i = 1; i <= fixes.length; i++) if (watch.grew(fixes.slice(0, i))) closed += 1;
    assert.equal(watch.loops, evaluateEnclosedLoop(fixes).loops.length, name);
    assert.equal(closed, watch.loops, `${name}: told more than once`);
  }
});

test("the way home is suggested only where it would really close a loop", () => {
  const nearlyRound = walk([[0, 0], [250, 0], [250, 150], [0, 150], [0, 110]]);
  assert.equal(evaluateEnclosedLoop(nearlyRound).enclosed, false);
  assert.equal(wouldEncloseAtStart(nearlyRound), true);
  assert.equal(wouldEncloseAtStart(walk([[0, 0], [600, 0], [600, 1], [110, 1]])), false, "doubling back");
  assert.equal(wouldEncloseAtStart(walk([[0, 0], [400, 0], [400, 300]])), false, "far from home");

  const watch = createLoopWatch();
  for (let i = 1; i <= nearlyRound.length; i++) watch.grew(nearlyRound.slice(0, i));
  assert.equal(watch.homeCloses, true);
  watch.clear();
  assert.deepEqual([watch.loops, watch.homeCloses], [0, false]);
});

test("a straight walk never triggers a full look", () => {
  assert.equal(isBackBesideRoute(walk([[0, 0], [900, 0]])), false);
  assert.equal(isBackBesideRoute(walk(block(250, 150))), true);
  assert.equal(isBackBesideRoute([]), false);
});

test("the longest session the app keeps stays inside the work budget and answers the same twice", () => {
  const laps: XY[] = [[0, 0]];
  for (let q = 0; q < 90; q++) laps.push(...block(300, 200).slice(1));
  const fixes = walk(laps, { noise: 6, step: 10 }).slice(0, 10_000);
  const first = evaluateEnclosedLoop(fixes);
  assert.ok(fixes.length > 8_000 && first.work <= ENCLOSED_LOOP_V2.maxWorkUnits);
  assert.equal(first.enclosed, true);
  assert.deepEqual(evaluateEnclosedLoop(fixes), first);
});

test("unusable input is refused, and the numbers are checked", () => {
  assert.equal(evaluateEnclosedLoop([]).reason, "insufficient_route");
  assert.equal(evaluateEnclosedLoop([...walk(block(200, 200)), { latitude: Number.NaN, longitude: 0, timestamp: T0 + 9e6 }]).reason, "insufficient_route");
  const far = { latitude: 60, longitude: 20, timestamp: T0 + 9e6 };
  assert.equal(evaluateEnclosedLoop([...walk(block(200, 200)), far]).enclosed, true, "a loop before a far jump still counts");
  assert.equal(evaluateEnclosedLoop([walk(block(200, 200))[0]!, far, far, far]).reason, "route_outside_local_frame");
  assert.deepEqual(enclosedLoopRuleProblems(ENCLOSED_LOOP_V2), []);
  assert.equal(enclosedLoopRuleProblems({ ...ENCLOSED_LOOP_V2, maxClosureMeters: 130 }).length, 1);
});

test("a loop closed in good signal stays closed when an hour of poor signal follows", () => {
  for (let seed = 1; seed <= 5; seed++) {
    const loop = walk(block(80, 80), { noise: 4, seed });
    const start = loop[loop.length - 1]!.timestamp;
    const after = walk([[0, 0], [-4000, 0]], { step: 70, noise: 20, accuracy: 32, seed })
      .slice(1).map((f) => ({ ...f, timestamp: start + (f.timestamp - T0) }));
    assert.ok(after.length > loop.length, "most of the walk has poor signal");
    assert.equal(evaluateEnclosedLoop(loop).enclosed, true);
    assert.equal(evaluateEnclosedLoop([...loop, ...after]).enclosed, true, `seed ${seed}`);
  }
});

/** The same route with a rest of `ms` before fix `index`; the phone gives no accepted fix while standing. */
const rest = (route: LoopFix[], index: number, ms: number) =>
  route.map((f, i) => (i < index ? f : { ...f, timestamp: f.timestamp + ms }));

test("stopping to talk halfway round does not keep the loop open", () => {
  const route = walk(block(250, 150), { noise: 3 });
  for (const minutes of [2, 4, 10, 29]) {
    assert.equal(evaluateEnclosedLoop(rest(route, 25, minutes * 60_000)).enclosed, true, `${minutes} minutes`);
  }
  assert.equal(evaluateEnclosedLoop(rest(route, 25, 40 * 60_000)).enclosed, false, "too long to be one walk");
});

test("a rest joins only what is close by, never across a pause or a missing stretch", () => {
  const route = walk(block(250, 150));
  const missing = rest(route, 25, 180_000).filter((_, i) => i < 20 || i >= 25);
  assert.equal(evaluateEnclosedLoop(missing).enclosed, false, "84 m nobody saw");
  const rested = rest(route, 25, 180_000);
  const at = rested[24]!.timestamp + 60_000;
  assert.equal(evaluateEnclosedLoop(rested, [{ startedAt: at, endedAt: at + 30_000 }]).enclosed, false);
  const thereAndBack = walk([[0, 0], [600, 0], [0, 0]], { noise: 4 });
  assert.equal(evaluateEnclosedLoop(rest(thereAndBack, 43, 300_000)).enclosed, false);
});
