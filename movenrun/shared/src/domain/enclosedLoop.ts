/**
 * Did this route enclose ground?
 *
 * One answer for the words on screen, the green shape and the local capture.
 * The sealing engine (`./sealing`, rules version 1) calls a route closed when
 * it cut its own line anywhere or finished within 150 m of its start. Both are
 * true of routes that enclose nothing: an out-and-back along one street, a
 * short stroll to a bench, a person standing still while GPS drifts. This
 * module asks the stricter question and returns the shape itself, so nothing
 * can be called a loop that cannot be drawn, or the other way round.
 *
 * ## The rule
 *
 * 1. **Observed steps only.** The line between two consecutive accepted fixes
 *    is evidence only if nothing broke it (no `breakBefore`, no pause, no
 *    unobserved bridge) and it is within the step limits below. Every other
 *    step is a gap, and no loop may contain one.
 * 2. **Candidates come from accepted fixes.** Inside one unbroken stretch, a
 *    self-crossing closes the fixes between the two steps, and a near pass
 *    (fix `i` and a later fix `k` within the closing distance) closes `i..k`
 *    with one straight closing edge. Coming home is a near pass.
 * 3. **The candidate must enclose ground.** Retraced spurs are cut (a stick in
 *    front of a loop, a dead end, the way back along the same street). What
 *    remains is simplified and must have enough area, enough width, and little
 *    length that runs back along itself.
 *
 * ## GPS error
 *
 * Accepted fixes are spaced further apart as reported accuracy gets worse,
 * because the capture rule needs their uncertainty circles to be disjoint. So
 * the longest step and the closing distance allow for that spacing, while the
 * width and retrace distances grow with it: a walk up and down one street
 * recorded with 15 m error looks like two pavements 20 m apart.
 *
 * ## Status of the numbers
 *
 * Measured against simulated walks only; see `docs/ENCLOSED_LOOP.md`. They
 * are to be checked against recorded walks. Changing one is a new version.
 *
 * ## What it does not touch
 *
 * Distance, XP and verification: a route that encloses nothing is an ordinary,
 * valid walk. The server's own sealing answer is unchanged.
 *
 * Privacy: the returned shapes are location evidence. Callers keep them in
 * memory for the screen that draws them and never log, store or send them.
 *
 * Pure: no I/O and no clock.
 */
import { hasExplicitBreak } from "./evidence";
import { EARTH_RADIUS_M, haversineMeters, projector, RouteGeometryError, segmentCrossing, type PlanarPoint, type Projector } from "./geo";
import type { GeoCoordinate } from "./h3";
import { isUnobservedBridge } from "./measurement";
import type { PauseSource } from "./sealing";

export interface EnclosedLoopRule {
  name: "enclosed-loop";
  version: 2;
  /** Longest step between consecutive accepted fixes that counts as observed. */
  maxStepMeters: number;
  /** Longest time between consecutive accepted fixes that counts as observed. */
  maxStepMs: number;
  /**
   * A stop: standing still gives no accepted fix, so the next one can come much
   * later. Up to this distance and time the two sides still belong together.
   * The step is no longer than a closing edge the rule already accepts, so a
   * stop cannot make a loop that going round did not.
   */
  maxStillMeters: number;
  maxStillMs: number;
  /** Fastest observed step (the on-foot policy's limit). */
  maxSpeedMetersPerSecond: number;
  /** Longest closing edge with a good signal, and the ceiling it may grow to with a weak one. */
  minClosureMeters: number;
  maxClosureMeters: number;
  /** Douglas-Peucker tolerance for the loop before it is measured. */
  simplifyMeters: number;
  minAreaM2: number;
  minWidthMeters: number;
  maxRetracedShare: number;
  /** Retrace distance, also the spur-cutting distance. */
  retraceMeters: number;
  /** Work budget for one session, in elementary steps; past it the session fails closed. */
  maxWorkUnits: number;
  /**
   * GPS error raises the bar instead of sealing by itself. With `u` the
   * median reported accuracy of the loop's fixes (metres, capped at the
   * on-foot policy's 40 m; a fix with no accuracy counts as 40 m), the loop
   * is simplified at `max(simplifyMeters, u * simplifyPerAccuracy)`, retrace
   * (and spurs) are looked for within `max(retraceMeters, u * retracePerAccuracy)`
   * and the width must reach `max(minWidthMeters, u * widthPerAccuracy)`: an
   * out-and-back recorded with 15 m error looks like two sidewalks 20 m apart.
   */
  simplifyPerAccuracy: number;
  retracePerAccuracy: number;
  widthPerAccuracy: number;
  /** The closing distance is `u * closurePerAccuracy`, between the two closure limits. */
  closurePerAccuracy: number;
}

/** The numbers behind the rule; `docs/ENCLOSED_LOOP.md` has the measurements. */
export const ENCLOSED_LOOP_V2: Readonly<EnclosedLoopRule> = Object.freeze({
  name: "enclosed-loop",
  version: 2,
  maxStepMeters: 120,
  maxStepMs: 120_000,
  maxStillMeters: 60,
  maxStillMs: 1_800_000,
  maxSpeedMetersPerSecond: 12,
  minClosureMeters: 60,
  maxClosureMeters: 75,
  simplifyMeters: 10,
  minAreaM2: 2_000,
  minWidthMeters: 25,
  maxRetracedShare: 0.2,
  retraceMeters: 30,
  maxWorkUnits: 4_000_000,
  closurePerAccuracy: 4,
  simplifyPerAccuracy: 1,
  retracePerAccuracy: 2.7,
  widthPerAccuracy: 1.7,
});

/** Reported accuracy from which an unrecognised loop is blamed on the signal. */
export const WEAK_LOOP_ACCURACY_M = 14;

export function enclosedLoopRuleProblems(r: EnclosedLoopRule): string[] {
  const p: string[] = [];
  if (r.name !== "enclosed-loop" || r.version !== 2) p.push("unknown enclosed loop rule");
  if (!(r.maxStepMeters > 0 && r.maxStepMeters <= 200)) p.push("observed step must be above 0 and at most the 200 m continuity break");
  if (!(r.maxStepMs > 0)) p.push("observed step time must be positive");
  if (!(r.maxStillMeters >= 0 && r.maxStillMeters <= r.maxClosureMeters && r.maxStillMs >= r.maxStepMs)) p.push("a stop may not be longer than a closing edge");
  if (!(r.maxSpeedMetersPerSecond > 0 && r.maxSpeedMetersPerSecond <= 12)) p.push("observed step speed may not exceed the on-foot policy's 12 m/s");
  if (!(r.minClosureMeters >= 0 && r.minClosureMeters <= r.maxClosureMeters && r.maxClosureMeters <= r.maxStepMeters)) p.push("closing edge may not be longer than an observed step");
  if (!(r.simplifyMeters >= 0 && r.simplifyMeters <= 50)) p.push("simplification must be 0 to 50 m");
  if (!(r.minAreaM2 > 0)) p.push("minimum area must be positive");
  if (!(r.minWidthMeters > 0)) p.push("minimum width must be positive");
  if (!(r.maxRetracedShare >= 0 && r.maxRetracedShare <= 1)) p.push("retraced share must be 0 to 1");
  if (!(r.retraceMeters > 0)) p.push("retrace distance must be positive");
  if (!(Number.isInteger(r.maxWorkUnits) && r.maxWorkUnits >= 10_000 && r.maxWorkUnits <= 50_000_000)) p.push("work budget must be a whole number from 10,000 to 50,000,000");
  for (const k of ["closurePerAccuracy", "simplifyPerAccuracy", "retracePerAccuracy", "widthPerAccuracy"] as const) {
    if (!(r[k] >= 0 && r[k] <= 10)) p.push(`${k} must be 0 to 10`);
  }
  return p;
}

export const LOOP_REASONS = [
  "enclosed", "no_closed_loop", "loop_too_small", "loop_retraced", "loop_too_thin", "insufficient_route", "route_outside_local_frame",
  "work_budget_exceeded",
] as const;
export type LoopReason = (typeof LOOP_REASONS)[number];

export interface LoopFix extends GeoCoordinate {
  timestamp: number;
  /** Reported horizontal accuracy in metres; absent or not finite counts as the policy's 40 m. */
  accuracy?: number | null;
  breakBefore?: boolean;
}

/** One enclosed shape: a simple open ring, the edge from last to first implied. */
export interface LoopShape {
  ring: GeoCoordinate[];
  areaM2: number;
  perimeterMeters: number;
}

/** The on-foot policy's weakest accepted accuracy (shared measurement policy). */
export const MAX_ACCURACY_M = 40;

export interface LoopMeasure {
  /** Median reported accuracy of the loop's fixes, as used. */
  uncertaintyMeters: number;
  areaM2: number;
  perimeterMeters: number;
  retracedShare: number;
  widthMeters: number;
}

export interface EnclosedLoopResult {
  version: number;
  enclosed: boolean;
  reason: LoopReason;
  /** The enclosed shapes, largest first, without shapes that repeat ground. Empty unless enclosed. */
  loops: LoopShape[];
  /** The route came back on itself, but the signal was too weak to tell what it enclosed. */
  weakSignal: boolean;
  /** For tests and measurement: the largest qualifying loop, or the largest candidate. */
  best: LoopMeasure | null;
  /** Work spent, in the budget's units. */
  work: number;
}

/* ── work budget ──────────────────────────────────────────────────────────── */

class BudgetExceeded extends Error {}

class Budget {
  spent = 0;
  constructor(readonly limit: number) {}
  /** Refuses (and stops the evaluation) before the spend would pass the limit. */
  spend(n: number): void {
    if (this.spent + n > this.limit) { this.spent = this.limit; throw new BudgetExceeded(); }
    this.spent += n;
  }
}

/* ── geometry ─────────────────────────────────────────────────────────────── */

function signedArea(p: readonly PlanarPoint[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!, b = p[(i + 1) % p.length]!;
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

const dist = (a: PlanarPoint, b: PlanarPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/** Even-odd test; a point on the boundary may go either way (its cell is on the loop anyway). */
function insideRing(p: PlanarPoint, ring: readonly PlanarPoint[]): boolean {
  let inside = false;
  for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
    const pa = ring[a]!, pb = ring[b]!;
    if ((pa.y > p.y) !== (pb.y > p.y) && p.x < ((pb.x - pa.x) * (p.y - pa.y)) / (pb.y - pa.y) + pa.x) inside = !inside;
  }
  return inside;
}

function pointSegmentDistance(p: PlanarPoint, a: PlanarPoint, b: PlanarPoint): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Douglas-Peucker on an open polyline, iterative. Keeps both ends. */
function simplifyOpen(p: readonly PlanarPoint[], tol: number, budget: Budget): PlanarPoint[] {
  if (p.length <= 2 || tol <= 0) return [...p];
  const keep = new Uint8Array(p.length);
  keep[0] = 1;
  keep[p.length - 1] = 1;
  const stack: [number, number][] = [[0, p.length - 1]];
  while (stack.length > 0) {
    const [i, j] = stack.pop()!;
    budget.spend(j - i);
    let worst = -1, at = -1;
    for (let k = i + 1; k < j; k++) {
      const d = pointSegmentDistance(p[k]!, p[i]!, p[j]!);
      if (d > worst) { worst = d; at = k; }
    }
    if (at >= 0 && worst > tol) {
      keep[at] = 1;
      stack.push([i, at], [at, j]);
    }
  }
  return p.filter((_, k) => keep[k] === 1);
}

/**
 * A closed ring simplified: split at the vertex farthest from the first, so
 * both halves are open polylines with fixed ends that lie on the ring.
 */
function simplifyRing(ring: readonly PlanarPoint[], tol: number, budget: Budget): PlanarPoint[] {
  if (ring.length <= 3) return [...ring];
  let far = 0, best = -1;
  for (let k = 1; k < ring.length; k++) {
    const d = dist(ring[k]!, ring[0]!);
    if (d > best) { best = d; far = k; }
  }
  budget.spend(ring.length);
  const first = simplifyOpen(ring.slice(0, far + 1), tol, budget);
  const second = simplifyOpen([...ring.slice(far), ring[0]!], tol, budget);
  return [...first, ...second.slice(1, -1)];
}

/**
 * Cut retraced spurs out of a closed ring (positions are cyclic; the edge
 * from the last point back to the first is part of the ring). From every
 * position, two pointers step outwards along the ring, each step taking the
 * move that keeps them closest, for as long as they stay within `radius` of
 * each other. When the path they enclose is longer than twice `radius`, it
 * ran out and back: it is a spur and is removed. On a straight line or a
 * corner the pointers part within about `radius` of path, so nothing that is
 * not a retrace is removed; a loop wider than `radius` is never collapsed.
 * Returns the kept positions in ring order.
 */
export function cutSpurs(ring: readonly PlanarPoint[], radius: number, budget: Budget = new Budget(Number.MAX_SAFE_INTEGER)): number[] {
  const n = ring.length;
  const all = Array.from({ length: n }, (_, i) => i);
  if (n < 4 || radius <= 0) return all;
  const edge = new Float64Array(n); // edge[i]: length from i to i + 1 (cyclic)
  for (let i = 0; i < n; i++) edge[i] = dist(ring[i]!, ring[(i + 1) % n]!);
  const removed = new Uint8Array(n);
  const mod = (i: number) => ((i % n) + n) % n;
  let m = 0;
  while (m < n) {
    if (removed[m]) { m += 1; continue; }
    let l = m - 1, r = m + 1; // unwrapped positions
    let path = edge[mod(l)]! + edge[mod(m)]!;
    budget.spend(1);
    if (dist(ring[mod(l)]!, ring[mod(r)]!) > radius) { m += 1; continue; }
    // Expand while the enclosed stretch stays a retrace and leaves at least 3 points of the ring.
    for (;;) {
      if (r - l + 1 >= n - 2) break;
      budget.spend(3);
      const a = dist(ring[mod(l - 1)]!, ring[mod(r)]!);
      const b = dist(ring[mod(l)]!, ring[mod(r + 1)]!);
      const c = dist(ring[mod(l - 1)]!, ring[mod(r + 1)]!);
      const best = Math.min(a, b, c);
      if (best > radius || removed[mod(l - 1)] || removed[mod(r + 1)]) break;
      if (best === c) { path += edge[mod(l - 1)]! + edge[mod(r)]!; l -= 1; r += 1; }
      else if (best === a) { path += edge[mod(l - 1)]!; l -= 1; }
      else { path += edge[mod(r)]!; r += 1; }
    }
    if (path > 2 * radius) {
      for (let q = l + 1; q < r; q++) removed[mod(q)] = 1;
      m = Math.max(m + 1, r);
    } else {
      m += 1;
    }
  }
  const kept = all.filter((i) => !removed[i]);
  return kept.length >= 3 ? kept : all.filter(() => false);
}

const RETRACE_SAMPLE_M = 5;
const ANTIPARALLEL_COS = -Math.SQRT1_2;

/** Measure a closed ring (the closing edge from last to first is implied). */
export function measureLoop(ring: readonly PlanarPoint[], rule: EnclosedLoopRule, uncertaintyMeters: number, budget: Budget = new Budget(Number.MAX_SAFE_INTEGER)): LoopMeasure {
  const s = simplifyRing(ring, Math.max(rule.simplifyMeters, uncertaintyMeters * rule.simplifyPerAccuracy), budget);
  const retraceMeters = Math.max(rule.retraceMeters, uncertaintyMeters * rule.retracePerAccuracy);
  const n = s.length;
  const areaM2 = Math.abs(signedArea(s));
  const edges: { a: PlanarPoint; b: PlanarPoint; len: number; ux: number; uy: number }[] = [];
  let perimeterMeters = 0;
  for (let i = 0; i < n; i++) {
    const a = s[i]!, b = s[(i + 1) % n]!;
    const len = dist(a, b);
    perimeterMeters += len;
    edges.push({ a, b, len, ux: len > 0 ? (b.x - a.x) / len : 0, uy: len > 0 ? (b.y - a.y) / len : 0 });
  }
  // Retrace through a grid of edges (cell = retrace distance): each sample tests only nearby edges.
  const cell = Math.max(retraceMeters, 1);
  const grid = new Map<string, number[]>();
  edges.forEach((e, i) => {
    if (e.len === 0) return;
    const x0 = Math.floor((Math.min(e.a.x, e.b.x) - cell) / cell), x1 = Math.floor((Math.max(e.a.x, e.b.x) + cell) / cell);
    const y0 = Math.floor((Math.min(e.a.y, e.b.y) - cell) / cell), y1 = Math.floor((Math.max(e.a.y, e.b.y) + cell) / cell);
    budget.spend((x1 - x0 + 1) * (y1 - y0 + 1));
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
      const k = `${gx},${gy}`;
      const bucket = grid.get(k);
      if (bucket) bucket.push(i); else grid.set(k, [i]);
    }
  });
  let retraced = 0;
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i]!;
    if (e.len === 0) continue;
    const samples = Math.max(1, Math.ceil(e.len / RETRACE_SAMPLE_M));
    for (let k = 0; k < samples; k++) {
      const f = (k + 0.5) / samples;
      const p = { x: e.a.x + (e.b.x - e.a.x) * f, y: e.a.y + (e.b.y - e.a.y) * f };
      const near = grid.get(`${Math.floor(p.x / cell)},${Math.floor(p.y / cell)}`) ?? [];
      budget.spend(1 + near.length);
      for (const j of near) {
        if (j === i) continue;
        const o = edges[j]!;
        if (e.ux * o.ux + e.uy * o.uy > ANTIPARALLEL_COS) continue;
        if (pointSegmentDistance(p, o.a, o.b) <= retraceMeters) { retraced += e.len / samples; break; }
      }
    }
  }
  return {
    uncertaintyMeters,
    areaM2,
    perimeterMeters,
    retracedShare: perimeterMeters > 0 ? Math.min(1, retraced / perimeterMeters) : 1,
    widthMeters: perimeterMeters > 0 ? (2 * areaM2) / perimeterMeters : 0,
  };
}

function verdictOf(m: LoopMeasure, rule: EnclosedLoopRule): LoopReason {
  if (!(m.areaM2 >= rule.minAreaM2)) return "loop_too_small";
  if (m.retracedShare > rule.maxRetracedShare) return "loop_retraced";
  if (m.widthMeters < Math.max(rule.minWidthMeters, m.uncertaintyMeters * rule.widthPerAccuracy)) return "loop_too_thin";
  return "enclosed";
}

/* ── the evaluation ───────────────────────────────────────────────────────── */

interface Candidate {
  /** First fix of the loop. */
  i: number;
  /** Last fix of the loop. */
  k: number;
  /** For an untrimmed crossing: the crossing point, which starts and ends the ring. */
  cross?: PlanarPoint;
}

/** Median reported accuracy of the given fixes, capped at the policy maximum; a missing one counts as the maximum. */
function uncertaintyOf(fixes: readonly LoopFix[], idx: readonly number[]): number {
  const acc = idx.map((q) => {
    const a = fixes[q]!.accuracy;
    return typeof a === "number" && Number.isFinite(a) && a >= 0 ? Math.min(a, MAX_ACCURACY_M) : MAX_ACCURACY_M;
  });
  if (acc.length === 0) return MAX_ACCURACY_M;
  acc.sort((x, y) => x - y);
  return acc[Math.floor((acc.length - 1) / 2)]!;
}

function observed(a: LoopFix, b: LoopFix, pauses: PauseSource, rule: EnclosedLoopRule): boolean {
  if (hasExplicitBreak(a, b, pauses)) return false;
  const dt = b.timestamp - a.timestamp;
  if (!(dt > 0)) return false;
  const d = haversineMeters(a, b);
  if (dt > rule.maxStepMs) return dt <= rule.maxStillMs && d <= rule.maxStillMeters;
  if (isUnobservedBridge(a, b)) return false;
  return d <= rule.maxStepMeters && d / (dt / 1000) <= rule.maxSpeedMetersPerSecond;
}

/** Fixes either side of one whose accuracies are read together. */
const LOCAL_FIXES = 7;

/** For every fix, the median accuracy of the fixes around it. */
function localUncertainty(fixes: readonly LoopFix[]): Float64Array {
  const around: number[] = [];
  return Float64Array.from(fixes, (_, q) => {
    around.length = 0;
    for (let j = Math.max(0, q - LOCAL_FIXES); j <= Math.min(fixes.length - 1, q + LOCAL_FIXES); j++) around.push(j);
    return uncertaintyOf(fixes, around);
  });
}

/** Most fixes looked at per grid cell and direction when searching for a near pass. */
const NEAR_SCAN_PER_CELL = 64;
/** How many of the largest rings are measured again as one whole. */
const WHOLE_LOOKS = 6;
/** Most earlier steps tested for a crossing in one grid cell (the latest ones). */
const CROSS_SCAN_PER_CELL = 64;

/**
 * Whether the accepted fixes of one session enclose ground under `rule`, and
 * the shapes they enclose. Pass only fixes the capture rule accepted, in time
 * order, and the session's own pauses.
 */
export function evaluateEnclosedLoop(fixes: readonly LoopFix[], pauses: PauseSource = [],
  rule: EnclosedLoopRule = ENCLOSED_LOOP_V2): EnclosedLoopResult {
  const budget = new Budget(rule.maxWorkUnits);
  const out = (reason: LoopReason, extra: Partial<EnclosedLoopResult> = {}): EnclosedLoopResult =>
    ({ version: rule.version, enclosed: false, reason, loops: [], weakSignal: false, best: null, work: budget.spent, ...extra });
  const valid = fixes.every((f) => Number.isFinite(f.latitude) && Number.isFinite(f.longitude) && Number.isFinite(f.timestamp)
    && Math.abs(f.latitude) <= 90 && Math.abs(f.longitude) <= 180);
  if (!valid || fixes.length < 4) return out("insufficient_route");

  // A route that leaves the local frame (100 km) is judged on the part inside it.
  let frame!: Projector;
  const pts: PlanarPoint[] = [];
  try {
    frame = projector(fixes[0]!);
    for (const f of fixes) pts.push(frame.project(f));
  } catch (err) {
    if (!(err instanceof RouteGeometryError)) throw err;
    if (pts.length < 4) return out("route_outside_local_frame");
  }
  const n = pts.length;

  // Stretches (maximal runs of fixes joined by observed steps) and path length along the route.
  const stretchOf = new Int32Array(n);
  const along = new Float64Array(n);
  let stretches = 1;
  for (let i = 1; i < n; i++) {
    if (!observed(fixes[i - 1]!, fixes[i]!, pauses, rule)) stretches += 1;
    stretchOf[i] = stretches - 1;
    along[i] = along[i - 1]! + dist(pts[i - 1]!, pts[i]!);
  }
  // Isoperimetric bound: a ring shorter than this cannot reach the minimum area, whatever its shape.
  const minRing = 2 * Math.sqrt(Math.PI * rule.minAreaM2);
  /* The signal around each fix, not of the whole session: a loop closed in
     good signal must stay closed when an hour of poor signal follows. */
  const localU = localUncertainty(fixes);
  const uAt = (i: number, k: number) => (localU[i]! + localU[k]!) / 2;
  const closureAt = (i: number, k: number) =>
    Math.min(rule.maxClosureMeters, Math.max(rule.minClosureMeters, uAt(i, k) * rule.closurePerAccuracy));
  const closure = rule.maxClosureMeters;
  const cell = Math.max(closure, rule.maxStepMeters, 1);
  // Sticks are trimmed at the retrace distance for the accuracy around them; each loop's spurs are then cut at its own retrace distance (the
  // same distance the retrace test uses, so nothing it would accept is cut).

  let best: LoopMeasure | null = null;
  let bestReason: LoopReason = "no_closed_loop";
  const claim = new Uint8Array(n);
  let claimed = 0;
  let largest: LoopMeasure | null = null;
  const shapes: PlanarPoint[][] = [];

  try {
    /** Shrink a near pass from both ends while the route runs back along itself (a stick in front of the loop). */
    // Memo: the pair last trimmed from fix i (one per i) and where it ended,
    // so the many passes along one stick are walked back once, not once each.
    const memoK = new Int32Array(n).fill(-1), memoI = new Int32Array(n), memoTo = new Int32Array(n);
    const trim = (i0: number, k0: number): [number, number] => {
      let i = i0, k = k0;
      const seen: number[] = [];
      let end: [number, number];
      for (;;) {
        if (memoK[i] === k) { end = [memoI[i]!, memoTo[i]!]; break; }
        seen.push(i, k);
        if (k - i < 4) { end = [i, k]; break; }
        budget.spend(3);
        const a = dist(pts[i + 1]!, pts[k]!), b = dist(pts[i]!, pts[k - 1]!), c = dist(pts[i + 1]!, pts[k - 1]!);
        const m = Math.min(a, b, c);
        if (m > Math.max(rule.retraceMeters, uAt(i, k) * rule.retracePerAccuracy)) { end = [i, k]; break; }
        if (m === c) { i += 1; k -= 1; } else if (m === a) i += 1; else k -= 1;
      }
      for (let q = 0; q < seen.length; q += 2) { memoK[seen[q]!] = seen[q + 1]!; memoI[seen[q]!] = end[0]; memoTo[seen[q]!] = end[1]; }
      return end;
    };
    const candidates = new Map<string, Candidate>();
    const addNear = (i0: number, k1: number) => {
      // Slide the closing fix to the nearest point of the route around it (the
      // same stretch), so a pass along a stick pairs each fix with its
      // opposite and the trim can walk the pair back to where the loop starts.
      let k0 = k1;
      const d0 = (k: number) => dist(pts[i0]!, pts[k]!);
      for (let moves = 0; moves < n; moves++) {
        budget.spend(2);
        if (k0 + 1 < n && stretchOf[k0 + 1] === stretchOf[i0] && d0(k0 + 1) < d0(k0)) k0 += 1;
        else if (k0 - 1 > i0 && d0(k0 - 1) < d0(k0)) k0 -= 1;
        else break;
      }
      if (along[k0]! - along[i0]! + closure < minRing) return;
      const [i, k] = trim(i0, k0);
      if (along[k]! - along[i]! + closure < minRing) return;
      const id = `${i}:${k}`;
      if (!candidates.has(id)) candidates.set(id, { i, k });
    };

    // (b) near passes inside one stretch: for each fix, the latest later fix
    // within the closing distance and the first one after the route has gone
    // far enough to come back (path length over the isoperimetric bound).
    {
      const grid = new Map<string, number[]>();
      for (let i = 0; i < n; i++) {
        const k0 = `${Math.floor(pts[i]!.x / cell)},${Math.floor(pts[i]!.y / cell)}`;
        const bucket = grid.get(k0);
        if (bucket) bucket.push(i); else grid.set(k0, [i]);
      }
      budget.spend(n);
      for (let i = 0; i < n; i++) {
        const p = pts[i]!;
        const gx = Math.floor(p.x / cell), gy = Math.floor(p.y / cell);
        let latest = -1, first = -1;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          const bucket = grid.get(`${gx + dx},${gy + dy}`);
          if (!bucket) continue;
          // Latest: scan from the end.
          for (let q = bucket.length - 1, seen = 0; q >= 0 && seen < NEAR_SCAN_PER_CELL; q--, seen++) {
            const k = bucket[q]!;
            if (k <= latest || k <= i) break;
            budget.spend(1);
            if (stretchOf[k] === stretchOf[i] && dist(pts[k]!, p) <= closureAt(i, k)) { latest = k; break; }
          }
          // First return: binary search past the minimum ring length, then scan forward.
          let lo = 0, hi = bucket.length;
          while (lo < hi) { const mid = (lo + hi) >> 1; if (along[bucket[mid]!]! - along[i]! < minRing - closure || bucket[mid]! <= i) lo = mid + 1; else hi = mid; }
          budget.spend(Math.ceil(Math.log2(bucket.length + 1)));
          for (let q = lo, seen = 0; q < bucket.length && seen < NEAR_SCAN_PER_CELL; q++, seen++) {
            const k = bucket[q]!;
            if (first >= 0 && k >= first) break;
            if (stretchOf[k] !== stretchOf[i]) break;
            budget.spend(1);
            if (dist(pts[k]!, p) <= closureAt(i, k)) { first = k; break; }
          }
        }
        if (latest >= 0) addNear(i, latest);
        if (first >= 0 && first !== latest) addNear(i, first);
      }
    }

    // (a) strict self-crossings of observed steps within one stretch.
    {
      const grid = new Map<string, number[]>();
      for (let s = 1; s < n; s++) {
        if (stretchOf[s] !== stretchOf[s - 1]) continue;
        const a = pts[s - 1]!, b = pts[s]!;
        const x0 = Math.floor(Math.min(a.x, b.x) / cell), x1 = Math.floor(Math.max(a.x, b.x) / cell);
        const y0 = Math.floor(Math.min(a.y, b.y) / cell), y1 = Math.floor(Math.max(a.y, b.y) / cell);
        const seen = new Set<number>();
        for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
          const k0 = `${gx},${gy}`;
          const bucket = grid.get(k0);
          if (bucket) {
            // The most recent steps in the cell only: a crossing with an older
            // pass also crosses or nears a later one, which makes a smaller loop.
            const from = Math.max(0, bucket.length - CROSS_SCAN_PER_CELL);
            budget.spend(bucket.length - from);
            for (let bq = bucket.length - 1; bq >= from; bq--) {
              const t = bucket[bq]!;
              if (seen.has(t) || t >= s - 1 || stretchOf[t] !== stretchOf[s]) continue;
              seen.add(t);
              const c = segmentCrossing(pts[t - 1]!, pts[t]!, a, b);
              if (!c) continue;
              if (along[s - 1]! - along[t]! + 2 * cell < minRing) continue;
              const [i, k] = trim(t, s - 1);
              const id = `${i}:${k}`;
              if (candidates.has(id)) continue;
              if (i === t && k === s - 1) {
                const p0 = pts[t - 1]!, p1 = pts[t]!;
                candidates.set(id, { i, k, cross: { x: p0.x + (p1.x - p0.x) * c.s, y: p0.y + (p1.y - p0.y) * c.s } });
              } else if (along[k]! - along[i]! + closure >= minRing) {
                candidates.set(id, { i, k });
              }
            }
            bucket.push(s);
          } else {
            grid.set(k0, [s]);
          }
        }
      }
    }

    if (candidates.size === 0) return out("no_closed_loop");
    // Smallest first (cheap to measure; repeated laps qualify on one lap and
    // every longer ring over the same fixes is then skipped); ties by
    // position, so the order is a property of the route.
    const ordered = [...candidates.values()].sort((x, y) => (x.k - x.i) - (y.k - y.i) || x.i - y.i || x.k - y.k);
    budget.spend(ordered.length * Math.ceil(Math.log2(ordered.length + 1)));
    // Claimed fixes counted in a Fenwick tree, so the skip test is logarithmic.
    const tree = new Int32Array(n + 1);
    const mark = (q: number) => { for (let x = q + 1; x <= n; x += x & -x) tree[x]! += 1; };
    const upTo = (q: number) => { let t = 0; for (let x = q + 1; x > 0; x -= x & -x) t += tree[x]!; return t; };

    // Every candidate from small to large, then the largest few again even if
    // smaller loops already account for all their fixes: a narrow block closes
    // first across its own width, and the shape to draw is the whole block.
    const skipped: Candidate[] = [];
    const look = (c: Candidate, whole: boolean) => {
      budget.spend(2 * Math.ceil(Math.log2(n + 1)));
      if (!whole && upTo(c.k) - (c.i > 0 ? upTo(c.i - 1) : 0) === c.k - c.i + 1) { skipped.push(c); return; }
      const ringIdx: number[] = [];
      const ringPts: PlanarPoint[] = [];
      if (c.cross) { ringIdx.push(-1); ringPts.push(c.cross); }
      for (let q = c.i; q <= c.k; q++) { ringIdx.push(q); ringPts.push(pts[q]!); }
      budget.spend(ringPts.length);
      const ringU = uncertaintyOf(fixes, ringIdx.filter((q) => q >= 0));
      const spurRadius = Math.max(rule.retraceMeters, ringU * rule.retracePerAccuracy);
      // Edges longer than the spur radius (the closing edge, a sparse step)
      // get points every radius at most, never claimable (index -1), so a
      // spur that returns along such an edge is seen and cut.
      const dIdx: number[] = [];
      const dPts: PlanarPoint[] = [];
      for (let q = 0; q < ringPts.length; q++) {
        const a = ringPts[q]!, b = ringPts[(q + 1) % ringPts.length]!;
        dIdx.push(ringIdx[q]!); dPts.push(a);
        const parts = Math.ceil(dist(a, b) / spurRadius);
        for (let j = 1; j < parts; j++) { dIdx.push(-1); dPts.push({ x: a.x + ((b.x - a.x) * j) / parts, y: a.y + ((b.y - a.y) * j) / parts }); }
      }
      budget.spend(dPts.length);
      ringIdx.length = 0; ringIdx.push(...dIdx);
      ringPts.length = 0; ringPts.push(...dPts);
      const keep = cutSpurs(ringPts, spurRadius, budget);
      if (keep.length < 3) { if (bestReason === "no_closed_loop") bestReason = "loop_too_small"; return; }
      const kept = keep.map((q) => ringPts[q]!);
      const keptIdx = keep.map((q) => ringIdx[q]!).filter((q) => q >= 0);
      const u = uncertaintyOf(fixes, keptIdx);
      // Cheap bound: simplification within the tolerance changes the area by
      // at most that times the perimeter, so a ring below this cannot pass.
      const raw = Math.abs(signedArea(kept));
      let rawPerimeter = 0;
      for (let q = 0; q < kept.length; q++) rawPerimeter += dist(kept[q]!, kept[(q + 1) % kept.length]!);
      budget.spend(kept.length);
      const m: LoopMeasure = raw + Math.max(rule.simplifyMeters, u * rule.simplifyPerAccuracy) * rawPerimeter < rule.minAreaM2
        ? { uncertaintyMeters: u, areaM2: raw, perimeterMeters: rawPerimeter, retracedShare: Number.NaN, widthMeters: (2 * raw) / Math.max(rawPerimeter, 1e-9) }
        : measureLoop(kept, rule, u, budget);
      const reason = verdictOf(m, rule);
      const shape = reason === "enclosed" ? largestSimpleRing(kept, budget) : null;
      /* What passed the measure must also be drawable at that size: a tangle
         of small knots adds up to area without any one shape to colour. */
      if (shape !== null && Math.abs(signedArea(shape)) >= rule.minAreaM2) {
        for (const q of keptIdx) if (!claim[q]) { claim[q] = 1; claimed += 1; mark(q); }
        shapes.push(shape);
        if (largest === null || m.areaM2 > largest.areaM2) largest = m;
      } else if (best === null || m.areaM2 > best.areaM2) {
        best = m;
        bestReason = reason === "enclosed" ? "loop_too_small" : reason;
      }
    };
    for (const c of ordered) look(c, false);
    for (const c of skipped.slice(-WHOLE_LOOKS).reverse()) look(c, true);
  } catch (err) {
    if (!(err instanceof BudgetExceeded)) throw err;
    if (claimed === 0) return out("work_budget_exceeded", { best });
  }
  if (shapes.length > 0) {
    return { version: rule.version, enclosed: true, reason: "enclosed", loops: distinctShapes(shapes, frame), weakSignal: false,
      best: largest, work: budget.spent };
  }
  return out(bestReason, { best, weakSignal: best !== null && best.uncertaintyMeters >= WEAK_LOOP_ACCURACY_M });
}

/* ── while the route is still growing ─────────────────────────────────────── */

/** How close to an earlier part of the route a fix must be to be worth a full look. */
const RETURN_LOOK_M = ENCLOSED_LOOP_V2.maxClosureMeters;
/** Path that must lie between the two, so an ordinary step never counts as a return. */
const RETURN_PATH_M = 2 * Math.sqrt(Math.PI * ENCLOSED_LOOP_V2.minAreaM2) - ENCLOSED_LOOP_V2.maxClosureMeters;
/** Shortest time between two full looks at a growing route, and the longer rest
 *  after a costly one, so a long walk of many laps never keeps the phone busy. */
const LOOK_EVERY_MS = 10_000;
const REST_MS_PER_UNIT = 0.02;
/** How far from the start the way home is suggested, and the pace it is imagined at. */
const HOME_HINT_M = 150;
const HOME_STEP_M = 40;
const HOME_PACE_MPS = 1.3;

/** Whether the newest fix is back beside a part of the route walked earlier. */
export function isBackBesideRoute(fixes: readonly GeoCoordinate[]): boolean {
  const last = fixes[fixes.length - 1];
  if (!last) return false;
  let path = 0;
  for (let i = fixes.length - 2; i >= 0; i--) {
    path += haversineMeters(fixes[i]!, fixes[i + 1]!);
    if (path >= RETURN_PATH_M && haversineMeters(fixes[i]!, last) <= RETURN_LOOK_M) return true;
  }
  return false;
}

/**
 * Whether walking straight back to the start from here would enclose ground.
 *
 * Asked with the same rule as everything else, on the route plus that short
 * walk home, so the hint is never given on a route that only doubles back.
 */
export function wouldEncloseAtStart(fixes: readonly LoopFix[], pauses: PauseSource = []): boolean {
  const first = fixes[0], last = fixes[fixes.length - 1];
  if (!first || !last || fixes.length < 4) return false;
  const home = haversineMeters(last, first);
  if (home > HOME_HINT_M) return false;
  const steps = Math.max(1, Math.ceil(home / HOME_STEP_M));
  const walked: LoopFix[] = [...fixes];
  for (let q = 1; q <= steps; q++) {
    walked.push({
      latitude: last.latitude + ((first.latitude - last.latitude) * q) / steps,
      longitude: last.longitude + ((first.longitude - last.longitude) * q) / steps,
      timestamp: last.timestamp + Math.max(1_000, (home / HOME_PACE_MPS) * 1000 * (q / steps)),
      accuracy: last.accuracy,
    });
  }
  return evaluateEnclosedLoop(walked, pauses).enclosed;
}

export interface LoopWatch {
  /** Look at the route after it grew by one fix. True when a new loop closed. */
  grew(fixes: readonly LoopFix[]): boolean;
  readonly loops: number;
  /** Going back to the start from here would close the first loop. */
  readonly homeCloses: boolean;
  clear(): void;
}

/**
 * Watch a growing route without evaluating it on every fix: only when it comes
 * back beside itself or near its start, and at most every ten seconds. The
 * loop count never goes down, so a loop the player was told about stays.
 */
export function createLoopWatch(pauses: PauseSource = []): LoopWatch {
  let loops = 0, homeCloses = false, nextLook = -Infinity, waiting = false;
  return {
    grew(fixes) {
      const last = fixes[fixes.length - 1];
      if (!last) return false;
      const nearHome = loops === 0 && haversineMeters(fixes[0]!, last) <= HOME_HINT_M;
      if (!nearHome) homeCloses = false;
      waiting ||= nearHome || isBackBesideRoute(fixes);
      if (!waiting || last.timestamp < nextLook) return false;
      waiting = false;
      const result = evaluateEnclosedLoop(fixes, pauses);
      nextLook = last.timestamp + Math.max(LOOK_EVERY_MS, result.work * REST_MS_PER_UNIT);
      const found = result.loops.length;
      const closed = found > loops;
      if (closed) loops = found;
      homeCloses = nearHome && loops === 0 && wouldEncloseAtStart(fixes, pauses);
      return closed;
    },
    get loops() { return loops; },
    get homeCloses() { return homeCloses; },
    clear() { loops = 0; homeCloses = false; nextLook = -Infinity; waiting = false; },
  };
}

/* ── the shape to draw ────────────────────────────────────────────────────── */

/**
 * The largest simple loop inside a closed ring.
 *
 * GPS noise ties small knots into a recorded line, and a second lap winds
 * round the first. Walking the ring and cutting off a piece at every
 * self-crossing leaves simple pieces; the largest is the loop the player sees.
 */
export function largestSimpleRing(ring: readonly PlanarPoint[], budget: Budget = new Budget(Number.MAX_SAFE_INTEGER)): PlanarPoint[] | null {
  const n = ring.length;
  if (n < 3) return null;
  let extent = 0;
  for (let i = 0; i < n; i++) extent += dist(ring[i]!, ring[(i + 1) % n]!);
  const cell = Math.max(5, extent / n);
  let best: PlanarPoint[] | null = null, bestArea = 0;
  const offer = (piece: PlanarPoint[]) => {
    const area = Math.abs(signedArea(piece));
    if (piece.length >= 3 && area > bestArea) { best = piece; bestArea = area; }
  };
  /* path[q] to path[q + 1] is a kept edge; its number lets the grid tell a
     live edge from one that was cut away. */
  const path: PlanarPoint[] = [ring[0]!];
  const edgeId: number[] = [];
  const grid = new Map<string, { at: number; id: number }[]>();
  let nextId = 0;
  const cellsOf = (a: PlanarPoint, b: PlanarPoint) => {
    const keys: string[] = [];
    const x0 = Math.floor(Math.min(a.x, b.x) / cell), x1 = Math.floor(Math.max(a.x, b.x) / cell);
    const y0 = Math.floor(Math.min(a.y, b.y) / cell), y1 = Math.floor(Math.max(a.y, b.y) / cell);
    budget.spend((x1 - x0 + 1) * (y1 - y0 + 1));
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) keys.push(`${x},${y}`);
    return keys;
  };
  for (let i = 1; i <= n; i++) {
    const to = ring[i % n]!;
    for (;;) {
      const from = path[path.length - 1]!;
      if (from.x === to.x && from.y === to.y) break;
      const keys = cellsOf(from, to);
      let hitAt = -1, hitT = Infinity, hitPoint: PlanarPoint | null = null;
      for (const key of keys) {
        const bucket = grid.get(key);
        if (!bucket) continue;
        budget.spend(bucket.length);
        for (const { at, id } of bucket) {
          if (edgeId[at] !== id || at >= path.length - 2) continue;
          const a = path[at]!, b = path[at + 1]!;
          const c = segmentCrossing(a, b, from, to);
          if (c !== null && c.t < hitT) {
            hitT = c.t; hitAt = at;
            hitPoint = { x: a.x + (b.x - a.x) * c.s, y: a.y + (b.y - a.y) * c.s };
          }
        }
      }
      if (hitPoint === null) {
        const id = nextId++;
        const at = path.length - 1;
        edgeId[at] = id;
        for (const key of keys) {
          const bucket = grid.get(key);
          if (bucket) bucket.push({ at, id }); else grid.set(key, [{ at, id }]);
        }
        path.push(to);
        break;
      }
      /* Cut the loop off and go on from the crossing point. */
      offer([hitPoint, ...path.slice(hitAt + 1)]);
      path.length = hitAt + 1;
      edgeId.length = hitAt;
      const start = path[hitAt]!;
      const id = nextId++;
      edgeId[hitAt] = id;
      for (const key of cellsOf(start, hitPoint)) {
        const bucket = grid.get(key);
        if (bucket) bucket.push({ at: hitAt, id }); else grid.set(key, [{ at: hitAt, id }]);
      }
      path.push(hitPoint);
    }
  }
  const first = path[0]!, last = path[path.length - 1]!;
  if (path.length > 1 && first.x === last.x && first.y === last.y) path.pop();
  offer(path);
  return best;
}

/** The inverse of the local frame, for shapes a few kilometres across. */
function unproject(frame: Projector, p: PlanarPoint): GeoCoordinate {
  const { latitude, longitude } = frame.origin;
  const rad = Math.PI / 180;
  return {
    latitude: latitude + p.y / EARTH_RADIUS_M / rad,
    longitude: longitude + p.x / (EARTH_RADIUS_M * Math.cos(latitude * rad)) / rad,
  };
}

/** Largest first, leaving out a shape that mostly covers ground already covered. */
function distinctShapes(shapes: readonly PlanarPoint[][], frame: Projector): LoopShape[] {
  const ordered = shapes.map((ring) => ({ ring, area: Math.abs(signedArea(ring)) })).sort((a, b) => b.area - a.area);
  const kept: typeof ordered = [];
  for (const shape of ordered) {
    /* Points drawn a little in from the edge, because two shapes over the same
       steps share their edge exactly and an edge point can fall either way. */
    const cx = shape.ring.reduce((t, p) => t + p.x, 0) / shape.ring.length;
    const cy = shape.ring.reduce((t, p) => t + p.y, 0) / shape.ring.length;
    const covered = kept.some((other) => {
      let inside = 0;
      for (const p of shape.ring) if (insideRing({ x: cx + (p.x - cx) * 0.7, y: cy + (p.y - cy) * 0.7 }, other.ring)) inside += 1;
      return inside > shape.ring.length / 4;
    });
    if (!covered) kept.push(shape);
  }
  return kept.map(({ ring, area }) => {
    let perimeterMeters = 0;
    for (let q = 0; q < ring.length; q++) perimeterMeters += dist(ring[q]!, ring[(q + 1) % ring.length]!);
    return { ring: ring.map((p) => unproject(frame, p)), areaM2: area, perimeterMeters };
  });
}
