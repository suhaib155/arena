/**
 * Loop replay geometry and the streak week.
 *
 * The area is a Preview, but it is still a number the player reads, so it is
 * checked against shapes whose area is known. The replay must also stay a
 * shape: no coordinates may reach the drawn path.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { SESSION_RULES_VERSION, type SessionMetadata } from "@movenrun/shared/session";

import {
  MAX_DRAWN_POINTS,
  thinRing,
  finishedLoop,
  formatAreaKm2,
  pathLength,
  ringAreaKm2,
  ringToPath,
  teachingPath,
} from "../loopShape";
import { streakWeek, weekDoneCount } from "../streakWeek";
import type { TrackPoint } from "../geo";

const ORIGIN = { latitude: 28.5616, longitude: 77.2802 };
const M_PER_DEG_LAT = 111_195;
const M_PER_DEG_LON = M_PER_DEG_LAT * Math.cos((ORIGIN.latitude * Math.PI) / 180);
const T0 = 1_756_000_000_000;

function route(offsets: readonly (readonly [number, number])[]): TrackPoint[] {
  return offsets.map(([e, n], i) => ({
    latitude: ORIGIN.latitude + n / M_PER_DEG_LAT,
    longitude: ORIGIN.longitude + e / M_PER_DEG_LON,
    timestamp: T0 + i * 10_000,
    accuracy: 8,
  }));
}

function session(over: Partial<SessionMetadata> = {}): SessionMetadata {
  return {
    mode: "onFoot",
    rulesVersion: SESSION_RULES_VERSION,
    startedAt: T0 - 1_000,
    finishedAt: T0 + 600_000,
    pauses: [],
    ...over,
  };
}

test("a 500 m square encloses 0.25 km²", () => {
  const square = route([[0, 0], [500, 0], [500, 500], [0, 500]]);
  assert.ok(Math.abs(ringAreaKm2(square) - 0.25) < 0.001, `got ${ringAreaKm2(square)}`);
});

test("direction does not change the area, and a line has none", () => {
  const cw = route([[0, 0], [0, 300], [300, 300], [300, 0]]);
  const ccw = [...cw].reverse();
  assert.equal(ringAreaKm2(cw).toFixed(6), ringAreaKm2(ccw).toFixed(6));
  assert.equal(ringAreaKm2(route([[0, 0], [100, 0]])), 0);
});

test("area reads with two decimals below 1 km² and one above", () => {
  assert.equal(formatAreaKm2(0.2712), "0.27 km²");
  assert.equal(formatAreaKm2(1.234), "1.2 km²");
  assert.equal(formatAreaKm2(0.001), "< 0.01 km²");
  assert.equal(formatAreaKm2(0), "0 km²");
  assert.equal(formatAreaKm2(Number.NaN), "0 km²");
});

test("the drawn path holds no coordinates, only a box-relative shape", () => {
  const ring = route([[0, 0], [500, 0], [500, 500], [0, 500]]);
  const path = ringToPath(ring, 176, 14);
  assert.match(path, /^M[\d. LZ]+$/);
  for (const n of path.match(/-?\d+(\.\d+)?/g)!.map(Number)) {
    assert.ok(n >= 0 && n <= 176, `value ${n} escaped the box`);
  }
  assert.ok(!path.includes("28.56") && !path.includes("77.28"));
  assert.ok(pathLength(path) > 4 * 140, "a square loop's outline is drawn in full");
});

test("a route that came home replays as one loop with its area", () => {
  /* Out 400 m north, 300 m east, and back to 40 m from the start: inside the
     return radius, never cutting the trail. */
  const points = route([[0, 0], [0, 400], [300, 400], [300, 40], [40, 40]]);
  const loop = finishedLoop({ points, session: session() });
  assert.ok(loop !== null);
  assert.equal(loop!.loops, 1);
  assert.ok(loop!.areaKm2 > 0.1 && loop!.areaKm2 < 0.13, `got ${loop!.areaKm2}`);
});

test("an open route has nothing to replay, and missing provenance is unknown", () => {
  const open = route([[0, 0], [180, 0], [360, 0], [540, 0]]);
  assert.equal(finishedLoop({ points: open, session: session() }), null);
  const home = route([[0, 0], [0, 400], [300, 400], [300, 40], [40, 40]]);
  assert.equal(finishedLoop({ points: home }), null);
  assert.equal(finishedLoop({ points: home, session: session({ rulesVersion: 42 }) }), null);
});

test("a capacity-limited route does not replay a finish-near-start loop", () => {
  const home = route([[0, 0], [0, 400], [300, 400], [300, 40], [40, 40]]);
  assert.equal(finishedLoop({ points: home, session: session(), evidenceStatus: "capacity_limited" }), null);
});

test("teaching shapes: two loops close, out-and-back stays open", () => {
  assert.equal(teachingPath("circle", 84).closed, true);
  assert.equal(teachingPath("block", 84).closed, true);
  const open = teachingPath("outAndBack", 84);
  assert.equal(open.closed, false);
  assert.ok(!open.path.endsWith("Z"));
});

test("streak week: a 3-day run ending today fills three dots and nothing is red", () => {
  /* 2026-12-09 is a Wednesday. */
  const week = streakWeek(3, "2026-12-09", "2026-12-09");
  assert.deepEqual(week.map((d) => d.state), ["done", "done", "done", "upcoming", "upcoming", "upcoming", "upcoming"]);
  assert.deepEqual(week.map((d) => d.letter), ["M", "T", "W", "T", "F", "S", "S"]);
});

test("streak week: today is a ring until you move, past gaps are plain empty dots", () => {
  const week = streakWeek(1, "2026-12-08", "2026-12-09");
  assert.deepEqual(week.map((d) => d.state), ["missed", "done", "today", "upcoming", "upcoming", "upcoming", "upcoming"]);
  const fresh = streakWeek(0, null, "2026-12-13");
  assert.equal(fresh[6].state, "today");
  assert.ok(fresh.slice(0, 6).every((d) => d.state === "missed"));
});

test("replay and teaching copy never claim ground or mention money", () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  const copy = [
    "src/components/LoopReplayCard.tsx",
    "src/components/HowLoopsCard.tsx",
    "src/components/StreakWeek.tsx",
  ].map(read).join("\n");
  for (const banned of [/\bcaptur/i, /\bowned\b/i, /\bclaim/i, /\btoken/i, /\bearn/i, /\bdeed/i, /\bhex/i]) {
    assert.ok(!banned.test(copy), `found ${banned}`);
  }
  assert.match(read("src/components/LoopReplayCard.tsx"), /Preview/);
});

test("a route that crosses itself and then comes home counts the crossing loop only", () => {
  /* Lasso near the start, then out and back to within the return radius. */
  const points = route([[0, 0], [0, 60], [60, 60], [60, 30], [-30, 30], [-30, 300], [200, 300], [200, 40], [40, 20]]);
  const loop = finishedLoop({ points, session: session() });
  assert.ok(loop !== null);
  assert.equal(loop!.loops, 1, "the whole-route ring is not counted on top of the crossing loop");
  assert.ok(loop!.areaKm2 < 0.01, `the crossing loop is the small lasso, got ${loop!.areaKm2}`);
});

test("a very long ring is thinned before drawing, keeping both ends", () => {
  const long = Array.from({ length: 50_000 }, (_, i) => ({
    latitude: ORIGIN.latitude + Math.sin(i / 8000) / 1000,
    longitude: ORIGIN.longitude + Math.cos(i / 8000) / 1000,
  }));
  const thin = thinRing(long, MAX_DRAWN_POINTS);
  assert.equal(thin.length, MAX_DRAWN_POINTS);
  assert.equal(thin[0], long[0]);
  assert.equal(thin[thin.length - 1], long[long.length - 1]);
  const path = ringToPath(long, 176, 14);
  assert.ok(path.length < 5_000, `path stays small, got ${path.length}`);
});

test("a future last-active day never fills days after today", () => {
  const week = streakWeek(5, "2026-12-11", "2026-12-09");
  assert.ok(week.slice(3).every((d) => d.state === "upcoming"));
});

test("the week's done count only counts days actually moved on", () => {
  // Wednesday 9 Dec, three-day run ending today: Mon, Tue, Wed.
  assert.equal(weekDoneCount(streakWeek(3, "2026-12-09", "2026-12-09")), 3);
  // Nothing yet: today is open, not done.
  assert.equal(weekDoneCount(streakWeek(0, null, "2026-12-09")), 0);
});
