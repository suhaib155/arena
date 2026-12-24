/**
 * The loop shape drawn on a finished route.
 *
 * The shared enclosed-loop rule decides; these tests hold the picture to it. A
 * route the summary calls closed must have a shape, and one it calls open must
 * have none. What matters most is what is NOT filled: an open path, a path with
 * a hole in it, there and back along one street, and jitter.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { ENCLOSED_LOOP_V2, evaluateEnclosedLoop } from "@movenrun/shared/enclosedLoop";
import { SESSION_RULES_VERSION, type PauseInterval, type SessionMetadata } from "@movenrun/shared/session";

import { formatLoopArea, loopGeometryForRoute } from "../loopGeometry";
import { finishedSealLabel, sealFinishedRoute } from "../sealPreview";
import type { TrackPoint } from "../geo";

const ORIGIN = { latitude: 60.1699, longitude: 24.9384 };
const M_PER_DEG_LAT = 111_320;
const M_PER_DEG_LON = M_PER_DEG_LAT * Math.cos((ORIGIN.latitude * Math.PI) / 180);
const T0 = 1_756_000_000_000;

function route(offsets: readonly (readonly [number, number])[], breakAt: readonly number[] = []): TrackPoint[] {
  return offsets.map(([e, n], i) => ({
    latitude: ORIGIN.latitude + n / M_PER_DEG_LAT,
    longitude: ORIGIN.longitude + e / M_PER_DEG_LON,
    timestamp: T0 + i * 10_000,
    accuracy: 8,
    ...(breakAt.includes(i) ? { breakBefore: true } : {}),
  }));
}

function session(over: Partial<SessionMetadata> = {}): SessionMetadata {
  return {
    mode: "onFoot",
    rulesVersion: SESSION_RULES_VERSION,
    startedAt: T0 - 1_000,
    finishedAt: T0 + 3_600_000,
    pauses: [],
    ...over,
  };
}

/** Walk a straight edge in steps no longer than 30 m. */
function walk(...corners: [number, number][]): [number, number][] {
  const out: [number, number][] = [corners[0]!];
  for (let i = 1; i < corners.length; i++) {
    const [x0, y0] = corners[i - 1]!;
    const [x1, y1] = corners[i]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 30));
    for (let s = 1; s <= steps; s++) out.push([x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps]);
  }
  return out;
}

/** Approach from the south, circle a 300 m square, and cut your own trail.
 *  The cut is at x = 143 so it lands inside an edge: touching a fix is not a crossing. */
const LASSO = walk([0, -150], [0, 0], [300, 0], [300, 300], [-150, 300], [-150, 150], [143, 150], [143, -153]);
/** Same walk but it never crosses itself. */
const OPEN = walk([0, 0], [300, 0], [300, 300], [0, 300]);

test("a lasso fills only the enclosed stretch, not the approach", () => {
  const geometry = loopGeometryForRoute({ points: route(LASSO), session: session() });
  assert.ok(geometry, "the lasso closes a loop");
  assert.equal(geometry.rings.length, 1);
  assert.ok(geometry.areaM2 > ENCLOSED_LOOP_V2.minAreaM2);
  /* The approach leg (0,-150)→(0,0) is outside the loop. */
  const ring = geometry.rings[0]!;
  const southmost = Math.min(...ring.vertices.map((v) => v.latitude));
  const approachLat = ORIGIN.latitude + -150 / M_PER_DEG_LAT;
  assert.ok(southmost > approachLat, "the approach leg is not part of the ring");
});

test("every vertex is a recorded fix or the crossing the line itself defines", () => {
  const points = route(LASSO);
  const geometry = loopGeometryForRoute({ points, session: session() })!;
  const recorded = new Set(points.map((p) => `${p.latitude}|${p.longitude}`));
  const extra = geometry.rings[0]!.vertices.filter((v) => !recorded.has(`${v.latitude}|${v.longitude}`));
  assert.ok(extra.length <= 1, "at most one other vertex: the crossing point");
});

test("an open route has no shape", () => {
  assert.equal(loopGeometryForRoute({ points: route(OPEN), session: session() }), null);
});

test("stopping well short of the start leaves the route open", () => {
  const stoppedShort = walk([0, 0], [300, 0], [300, 300], [0, 300], [0, 100]);
  assert.equal(loopGeometryForRoute({ points: route(stoppedShort), session: session() }), null);
});

test("coming back near the start closes the shape, as the rule says", () => {
  /* 40 m short of the first fix: a loop to the rule, so the map must fill it. */
  const nearly = route(walk([0, 0], [300, 0], [300, 300], [0, 300], [0, 40]));
  const geometry = loopGeometryForRoute({ points: nearly, session: session() });
  assert.ok(geometry, "the words say closed, so there is a shape");
  assert.ok(geometry.areaM2 > 80_000 && geometry.areaM2 < 95_000, `got ${geometry.areaM2}`);
});

test("the picture, the words and the rule always agree", () => {
  const routes = {
    lasso: LASSO,
    open: OPEN,
    home: walk([0, 0], [300, 0], [300, 300], [0, 300], [0, 1]),
    nearly: walk([0, 0], [300, 0], [300, 300], [0, 300], [0, 40]),
    thereAndBack: [...walk([0, 0], [400, 0]), ...walk([400, 3], [0, 3])],
    smallBlock: walk([0, 0], [120, 0], [120, 60], [0, 60], [0, 5]),
  };
  const closed: string[] = [];
  for (const [name, offsets] of Object.entries(routes)) {
    const points = route(offsets);
    const seal = sealFinishedRoute({ points, session: session() });
    const geometry = loopGeometryForRoute({ points, session: session() });
    assert.equal(geometry !== null, seal?.sealed, name);
    assert.equal(geometry?.rings.length ?? 0, seal?.loops, name);
    assert.equal(/closed/.test(finishedSealLabel(seal)), geometry !== null, name);
    assert.deepEqual(geometry?.rings.map((r) => r.vertices) ?? [],
      evaluateEnclosedLoop(points).loops.map((l) => l.ring.map(({ latitude, longitude }) => ({ latitude, longitude }))), name);
    if (geometry) closed.push(name);
  }
  assert.deepEqual(closed, ["lasso", "home", "nearly", "smallBlock"]);
});

test("a start and finish within one step do bound a shape", () => {
  const closed = walk([0, 0], [300, 0], [300, 300], [0, 300], [0, 1]);
  const geometry = loopGeometryForRoute({ points: route(closed), session: session() });
  assert.ok(geometry);
  assert.ok(geometry.areaM2 > 80_000 && geometry.areaM2 < 100_000, `got ${geometry.areaM2}`);
});

test("a GPS gap is never bridged, even when the endpoints coincide", () => {
  const closed = walk([0, 0], [300, 0], [300, 300], [0, 300], [0, 1]);
  const points = route(closed, [8]);
  assert.equal(loopGeometryForRoute({ points, session: session() }), null);
});

test("a pause inside the loop prevents the fill", () => {
  const closed = walk([0, 0], [300, 0], [300, 300], [0, 300], [0, 1]);
  const points = route(closed);
  const pauses: PauseInterval[] = [{ startedAt: points[6]!.timestamp + 1_000, endedAt: points[7]!.timestamp - 1_000 }];
  assert.equal(loopGeometryForRoute({ points, session: session({ pauses }) }), null);
});

test("a crossing whose slice contains a pause is not filled", () => {
  const points = route(LASSO);
  const mid = Math.floor(points.length / 2);
  const pauses: PauseInterval[] = [{ startedAt: points[mid]!.timestamp + 1_000, endedAt: points[mid + 1]!.timestamp - 1_000 }];
  assert.equal(loopGeometryForRoute({ points, session: session({ pauses }) }), null);
});

test("stationary jitter and a retraced path confer no area", () => {
  const jitter: [number, number][] = [];
  for (let i = 0; i < 40; i++) jitter.push([Math.sin(i * 2.1) * 4, Math.cos(i * 1.7) * 4]);
  assert.equal(loopGeometryForRoute({ points: route(jitter), session: session() }), null);
  const out = walk([0, 0], [400, 0]);
  const back = walk([400, 3], [0, 3]);
  assert.equal(loopGeometryForRoute({ points: route([...out, ...back]), session: session() }), null);
});

test("a long thin sliver is not a place", () => {
  const sliver = walk([0, 0], [500, 0], [500, 6], [0, 6], [0, 1]);
  assert.equal(loopGeometryForRoute({ points: route(sliver), session: session() }), null);
});

test("a single fix, an empty route and a missing session are all null", () => {
  assert.equal(loopGeometryForRoute({ points: route([[0, 0]]), session: session() }), null);
  assert.equal(loopGeometryForRoute({ points: [], session: session() }), null);
  assert.equal(loopGeometryForRoute({ points: route(LASSO) }), null);
});

test("an unknown rules version draws only the line", () => {
  assert.equal(loopGeometryForRoute({ points: route(LASSO), session: session({ rulesVersion: 42 }) }), null);
});

test("the same input gives the same shape", () => {
  const a = loopGeometryForRoute({ points: route(LASSO), session: session() });
  const b = loopGeometryForRoute({ points: route(LASSO), session: session() });
  assert.deepEqual(a, b);
});

test("a figure eight fills each lobe once and does not double the total", () => {
  /* Two 200 m squares sharing a crossing in the middle. */
  const eight = walk([0, 0], [203, 197], [203, 0], [3, 197], [3, 0], [-197, 197], [-197, 0], [3, 197]);
  const geometry = loopGeometryForRoute({ points: route(eight), session: session() });
  assert.ok(geometry);
  const sum = geometry.rings.reduce((s, r) => s + r.areaM2, 0);
  assert.ok(Math.abs(geometry.areaM2 - sum) < sum * 0.02 || geometry.areaIsEstimate);
  assert.ok(geometry.areaM2 <= sum + 1);
});

test("repeating the same loop does not multiply the area", () => {
  const lap = walk([0, 0], [300, 0], [300, 300], [0, 300], [0, 1]);
  const twice = [...lap, ...walk([7, 5], [307, 4], [307, 304], [7, 304], [7, 5])];
  const once = loopGeometryForRoute({ points: route(lap), session: session() })!;
  const doubled = loopGeometryForRoute({ points: route(twice), session: session() });
  assert.ok(doubled, "the second lap still closes a loop");
  assert.ok(doubled.areaM2 < once.areaM2 * 1.15, `${doubled.areaM2} vs ${once.areaM2}`);
});

test("area wording", () => {
  assert.equal(formatLoopArea(196_000), "19.6 ha");
  assert.equal(formatLoopArea(850), "850 m²");
  assert.equal(formatLoopArea(196_000, true), "≈ 19.6 ha");
});

test("the adapter holds no storage, logging or network path", () => {
  const src = readFileSync(join(process.cwd(), "src/lib/loopGeometry.ts"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:])\/\/.*$/gm, "$1 ");
  for (const forbidden of ["AsyncStorage", "SecureStore", "console.", "fetch(", "FileSystem", "analytics", "react-native"]) {
    assert.ok(!src.includes(forbidden), forbidden);
  }
  assert.ok(!/convexHull|buffer\(|h3|cellBoundary/i.test(src), "no hull, buffer or cell union");
});
