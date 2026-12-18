/**
 * The shape a closed loop encloses, recovered from the recorded path.
 *
 * This is a display adapter. It decides nothing the sealing engine has not
 * already decided: it reads the engine's own events and rebuilds, from the
 * route the phone still holds, the ring each event closed. No rule is changed,
 * and nothing here is scored, submitted or stored.
 *
 * ## What it will draw
 *
 * A ring is returned only when the recorded line itself is a continuous,
 * simple, enclosed shape:
 *
 * - a `crossing` closure, whose entry and exit points are rebuilt from the
 *   event's own fractions and must agree with each other, or
 * - an `endpoints` closure whose first and last fixes coincide to within one
 *   tracker step. The 150 m return rule is a game rule, not evidence of a
 *   missing edge, so a route that merely finished nearby stays open and no
 *   closing leg is invented.
 *
 * Everything else — a pause, a gap, a lost fix, an unknown rules version, a
 * capacity-limited recording, an invalid index, a self-intersecting slice or a
 * sliver — yields no ring, and the caller shows the recorded line only.
 *
 * ## What it never does
 *
 * No convex hull, bounding box, buffer, road snapping, smoothing or cell union.
 * Vertices are recorded fixes plus the two crossing points the line itself
 * defines.
 *
 * ## Privacy
 *
 * The result is location evidence. Callers keep it in memory for the review
 * surface and drop it on discard, account switch and sign-out. It is not
 * written to the session result, analytics, logs or reward metadata.
 */
import { interpolateCoordinate, projector, RouteGeometryError, segmentCrossing, type PlanarPoint } from "@movenrun/shared/geo";
import { hasEvidenceBreak, type EvidenceStatus } from "@movenrun/shared/evidence";
import {
  createSealScanner,
  evaluateSealing,
  sealingRulesFor,
  type SealEvent,
  type SealMethod,
  type SealingRules,
} from "@movenrun/shared/sealing";
import type { SessionMetadata } from "@movenrun/shared/session";

import type { TrackPoint } from "./geo";
import type { LatLng } from "./mapGeometry";

/** A loop smaller than this is GPS wander, not somewhere the player went. */
export const MIN_LOOP_AREA_M2 = 400;
/** Mean width (2 x area / perimeter). A retraced street traced twice, a
 *  few metres apart, is long and thin; a block or a park is not. */
export const MIN_LOOP_MEAN_WIDTH_M = 12;
/** Start and finish this close are the same place. One tracker step. */
export const COINCIDENT_ENDPOINT_M = 2;
/** The two ways of rebuilding a crossing must land on the same spot. */
const CROSSING_AGREEMENT_M = 0.05;
/** Rings beyond this many vertices are not drawn: the simplicity check and the
 *  native overlay both grow with it. The recorded line is still shown. */
export const MAX_RING_VERTICES = 12_000;
const UNION_COLUMNS = 512;

export interface LoopRing {
  /** Open ring: the closing edge from the last vertex back to the first is implied. */
  vertices: LatLng[];
  areaM2: number;
  perimeterM: number;
  method: SealMethod;
}

export interface LoopGeometry {
  rings: LoopRing[];
  /** Unique area covered. Rings that overlap are counted once. */
  areaM2: number;
  /** True when overlapping rings forced a sampled union rather than a sum. */
  areaIsEstimate: boolean;
}

export interface LoopRouteInput {
  points: readonly TrackPoint[];
  session?: SessionMetadata;
  evidenceStatus?: EvidenceStatus;
}

/**
 * Rebuild the rings a finished route closed, or null when there are none.
 *
 * Evaluates once, with the same points, pauses and rules version the finish
 * summary uses, so the indices an event carries address the same array.
 */
export function loopGeometryForRoute(input: LoopRouteInput): LoopGeometry | null {
  const { points, session } = input;
  if (!session) return null;
  if (input.evidenceStatus === "capacity_limited") return null;
  const rules = sealingRulesFor(session.rulesVersion);
  if (rules === null) return null;
  const evaluation = evaluateSealing({ session, points, heldCells: null });
  if (evaluation.status !== "evaluated") return null;

  const rings: LoopRing[] = [];
  for (const event of evaluation.events) {
    const vertices = ringVertices(event, points, session, rules);
    if (vertices === null) continue;
    const ring = measureRing(vertices, event.method);
    if (ring !== null) rings.push(ring);
  }
  if (rings.length === 0) return null;
  const area = uniqueArea(rings);
  if (area === null) return null;
  return { rings, areaM2: area.areaM2, areaIsEstimate: area.estimate };
}

/* ── one event to one ring ────────────────────────────────────────────────── */

function ringVertices(
  event: SealEvent,
  points: readonly TrackPoint[],
  session: SessionMetadata,
  rules: SealingRules,
): LatLng[] | null {
  const { startIndex, endIndex, closure } = event;
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)) return null;
  if (startIndex < 0 || endIndex >= points.length || startIndex > endIndex) return null;

  if (closure.kind === "crossing") {
    /* The loop runs from the fix after the crossed edge to the fix before the
       crossing edge. Both edges must exist in the route. */
    if (startIndex < 1 || endIndex + 1 >= points.length) return null;
    const from = startIndex - 1;
    const to = endIndex + 1;
    if (!continuous(points, from, to, session, rules)) return null;
    const entry = interpolateCoordinate(points[from]!, points[startIndex]!, closure.priorFraction);
    const exit = interpolateCoordinate(points[endIndex]!, points[to]!, closure.closingFraction);
    let frame;
    try { frame = projector(entry); } catch (err) { if (err instanceof RouteGeometryError) return null; throw err; }
    let gap: number;
    try {
      const a = frame.project(entry);
      const b = frame.project(exit);
      gap = Math.hypot(a.x - b.x, a.y - b.y);
    } catch (err) { if (err instanceof RouteGeometryError) return null; throw err; }
    if (!(gap <= CROSSING_AGREEMENT_M)) return null;
    const out: LatLng[] = [{ latitude: entry.latitude, longitude: entry.longitude }];
    for (let i = startIndex; i <= endIndex; i++) out.push(latLng(points[i]!));
    return out;
  }

  if (closure.kind === "endpoints") {
    if (!continuous(points, startIndex, endIndex, session, rules)) return null;
    let frame;
    try { frame = projector(points[startIndex]!); } catch (err) { if (err instanceof RouteGeometryError) return null; throw err; }
    let gap: number;
    try {
      const a = frame.project(points[startIndex]!);
      const b = frame.project(points[endIndex]!);
      gap = Math.hypot(a.x - b.x, a.y - b.y);
    } catch (err) { if (err instanceof RouteGeometryError) return null; throw err; }
    if (!(gap <= COINCIDENT_ENDPOINT_M)) return null;
    const out: LatLng[] = [];
    for (let i = startIndex; i <= endIndex; i++) out.push(latLng(points[i]!));
    return out;
  }

  return null;
}

/**
 * Whether every step from `from` to `to` is observed movement.
 *
 * Reuses the engine's own continuity rules by feeding the slice to a fresh
 * scanner: a pause, a break flag, an oversized jump or an unobserved bridge
 * each start a new subpath. The drawing's own break rule is applied as well, so
 * a ring is never filled across a stretch the line is not drawn across.
 */
function continuous(
  points: readonly TrackPoint[],
  from: number,
  to: number,
  session: SessionMetadata,
  rules: SealingRules,
): boolean {
  if (to - from < 2) return false;
  const scanner = createSealScanner(rules, session.pauses);
  for (let i = from; i <= to; i++) {
    const point = points[i]!;
    if (i > from && hasEvidenceBreak(points[i - 1]!, point, session.pauses)) return false;
    scanner.push(point);
  }
  return scanner.subpathCount === 1 && scanner.unavailable === null && scanner.length === to - from + 1;
}

function latLng(point: TrackPoint): LatLng {
  return { latitude: point.latitude, longitude: point.longitude };
}

/* ── measuring and validating ─────────────────────────────────────────────── */

function measureRing(raw: readonly LatLng[], method: SealMethod): LoopRing | null {
  const vertices = dedupe(raw);
  if (vertices.length < 3 || vertices.length > MAX_RING_VERTICES) return null;
  const planar = toPlanar(vertices, vertices[0]!);
  if (planar === null) return null;
  const area = Math.abs(shoelace(planar));
  const perimeter = perimeterOf(planar);
  if (!(area >= MIN_LOOP_AREA_M2) || !(perimeter > 0)) return null;
  if ((2 * area) / perimeter < MIN_LOOP_MEAN_WIDTH_M) return null;
  if (!isSimple(planar)) return null;
  return { vertices, areaM2: area, perimeterM: perimeter, method };
}

function dedupe(vertices: readonly LatLng[]): LatLng[] {
  const out: LatLng[] = [];
  for (const v of vertices) {
    const last = out[out.length - 1];
    if (last && last.latitude === v.latitude && last.longitude === v.longitude) continue;
    out.push(v);
  }
  const first = out[0];
  const last = out[out.length - 1];
  if (out.length > 1 && first && last && first.latitude === last.latitude && first.longitude === last.longitude) out.pop();
  return out;
}

function toPlanar(vertices: readonly LatLng[], origin: LatLng): PlanarPoint[] | null {
  try {
    const frame = projector(origin);
    return vertices.map((v) => frame.project(v));
  } catch (err) {
    if (err instanceof RouteGeometryError) return null;
    throw err;
  }
}

function shoelace(ring: readonly PlanarPoint[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

function perimeterOf(ring: readonly PlanarPoint[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    sum += Math.hypot(a.x - b.x, a.y - b.y);
  }
  return sum;
}

/** No two non-adjacent edges may properly cross. Grid-bucketed so a 10,000
 *  vertex ring costs a few thousand tests rather than fifty million. */
function isSimple(ring: readonly PlanarPoint[]): boolean {
  const n = ring.length;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of ring) {
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
  }
  const cell = Math.max(10, Math.max(maxX - minX, maxY - minY) / 128);
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % n]!;
    const x0 = Math.floor(Math.min(a.x, b.x) / cell), x1 = Math.floor(Math.max(a.x, b.x) / cell);
    const y0 = Math.floor(Math.min(a.y, b.y) / cell), y1 = Math.floor(Math.max(a.y, b.y) / cell);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gy = y0; gy <= y1; gy++) {
        const key = `${gx},${gy}`;
        const bucket = buckets.get(key);
        if (bucket) bucket.push(i); else buckets.set(key, [i]);
      }
    }
  }
  for (const bucket of buckets.values()) {
    for (let x = 0; x < bucket.length; x++) {
      for (let y = x + 1; y < bucket.length; y++) {
        const i = bucket[x]!;
        const j = bucket[y]!;
        if (j === i + 1 || (i === 0 && j === n - 1)) continue;
        if (segmentCrossing(ring[i]!, ring[(i + 1) % n]!, ring[j]!, ring[(j + 1) % n]!) !== null) return false;
      }
    }
  }
  return true;
}

/* ── area, counted once ───────────────────────────────────────────────────── */

function uniqueArea(rings: readonly LoopRing[]): { areaM2: number; estimate: boolean } | null {
  if (rings.length === 1) return { areaM2: rings[0]!.areaM2, estimate: false };
  const origin = rings[0]!.vertices[0]!;
  const planar: PlanarPoint[][] = [];
  for (const ring of rings) {
    const p = toPlanar(ring.vertices, origin);
    if (p === null) return null;
    planar.push(p);
  }
  if (!anyOverlap(planar)) return { areaM2: rings.reduce((sum, r) => sum + r.areaM2, 0), estimate: false };
  return { areaM2: sampledUnion(planar), estimate: true };
}

interface Box { x0: number; x1: number; y0: number; y1: number }
function boxOf(ring: readonly PlanarPoint[]): Box {
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const p of ring) {
    if (p.x < box.x0) box.x0 = p.x; if (p.x > box.x1) box.x1 = p.x;
    if (p.y < box.y0) box.y0 = p.y; if (p.y > box.y1) box.y1 = p.y;
  }
  return box;
}

function anyOverlap(rings: readonly (readonly PlanarPoint[])[]): boolean {
  const boxes = rings.map(boxOf);
  for (let i = 0; i < rings.length; i++) {
    for (let j = i + 1; j < rings.length; j++) {
      const a = boxes[i]!, b = boxes[j]!;
      if (a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0) continue;
      return true; // Boxes overlap: measure the union rather than trust a sum.
    }
  }
  return false;
}

/** Area of the union by integrating the covered length of vertical scan lines. */
function sampledUnion(rings: readonly (readonly PlanarPoint[])[]): number {
  const boxes = rings.map(boxOf);
  const x0 = Math.min(...boxes.map((b) => b.x0));
  const x1 = Math.max(...boxes.map((b) => b.x1));
  const dx = (x1 - x0) / UNION_COLUMNS;
  if (!(dx > 0)) return 0;
  let total = 0;
  for (let c = 0; c < UNION_COLUMNS; c++) {
    const x = x0 + (c + 0.5) * dx;
    const spans: [number, number][] = [];
    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r]!;
      const box = boxes[r]!;
      if (x < box.x0 || x > box.x1) continue;
      const ys: number[] = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]!;
        const b = ring[(i + 1) % ring.length]!;
        if ((a.x <= x) === (b.x <= x)) continue;
        ys.push(a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y));
      }
      ys.sort((p, q) => p - q);
      for (let k = 0; k + 1 < ys.length; k += 2) spans.push([ys[k]!, ys[k + 1]!]);
    }
    spans.sort((p, q) => p[0] - q[0]);
    let covered = 0;
    let curStart = NaN, curEnd = NaN;
    for (const [s, e] of spans) {
      if (Number.isNaN(curEnd) || s > curEnd) {
        if (!Number.isNaN(curEnd)) covered += curEnd - curStart;
        curStart = s; curEnd = e;
      } else if (e > curEnd) curEnd = e;
    }
    if (!Number.isNaN(curEnd)) covered += curEnd - curStart;
    total += covered * dx;
  }
  return total;
}

/* ── words ────────────────────────────────────────────────────────────────── */

/** "19.6 ha" for a neighbourhood, "850 m²" for a courtyard. */
export function formatLoopArea(areaM2: number, estimate = false): string {
  const prefix = estimate ? "≈ " : "";
  if (areaM2 >= 10_000) return `${prefix}${(areaM2 / 10_000).toFixed(1)} ha`;
  return `${prefix}${Math.round(areaM2 / 10) * 10} m²`;
}
