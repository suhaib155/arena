/**
 * The shape a closed loop encloses, for the map and the summary.
 *
 * This is a display adapter. It decides nothing: the shared enclosed-loop rule
 * (`@movenrun/shared/enclosedLoop`) is the one answer for the words, the capture
 * and this picture, and its rings are drawn exactly as it returns them. A route
 * the rule leaves open has no shape, and the caller shows the recorded line only.
 *
 * The only thing worked out here is the ground covered, counted once where two
 * rings share some of it.
 *
 * ## Privacy
 *
 * The result is location evidence. Callers keep it in memory for the review
 * surface and drop it on discard, account switch and sign-out. It is not
 * written to the session result, analytics, logs or reward metadata.
 */
import { evaluateEnclosedLoop } from "@movenrun/shared/enclosedLoop";
import { projector, RouteGeometryError, type PlanarPoint } from "@movenrun/shared/geo";
import { sealingRulesFor } from "@movenrun/shared/sealing";
import type { SessionMetadata } from "@movenrun/shared/session";

import type { TrackPoint } from "./geo";
import type { LatLng } from "./mapGeometry";

const UNION_COLUMNS = 512;

export interface LoopRing {
  /** Open ring: the closing edge from the last vertex back to the first is implied. */
  vertices: LatLng[];
  areaM2: number;
}

export interface LoopGeometry {
  /** Largest first. */
  rings: LoopRing[];
  /** Unique area covered. Rings that overlap are counted once. */
  areaM2: number;
  /** True when overlapping rings forced a sampled union rather than a sum. */
  areaIsEstimate: boolean;
}

export interface LoopRouteInput {
  points: readonly TrackPoint[];
  session?: SessionMetadata;
}

/**
 * The rings a finished route closed, or null when there are none.
 *
 * Null in exactly the cases `sealFinishedRoute` does not call the route sealed:
 * the same points, pauses and rules-version check go to the same rule.
 */
export function loopGeometryForRoute({ points, session }: LoopRouteInput): LoopGeometry | null {
  if (!session || sealingRulesFor(session.rulesVersion) === null) return null;
  const { loops } = evaluateEnclosedLoop(points, session.pauses);
  if (loops.length === 0) return null;
  const rings = loops.map((loop): LoopRing => ({
    vertices: loop.ring.map(({ latitude, longitude }) => ({ latitude, longitude })),
    areaM2: loop.areaM2,
  }));
  const { areaM2, estimate } = uniqueArea(rings);
  return { rings, areaM2, areaIsEstimate: estimate };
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

/* ── area, counted once ───────────────────────────────────────────────────── */

function uniqueArea(rings: readonly LoopRing[]): { areaM2: number; estimate: boolean } {
  if (rings.length === 1) return { areaM2: rings[0]!.areaM2, estimate: false };
  const origin = rings[0]!.vertices[0]!;
  const planar: PlanarPoint[][] = [];
  for (const ring of rings) {
    const p = toPlanar(ring.vertices, origin);
    // Loops too far apart for one local frame: the largest is still a true size.
    if (p === null) return { areaM2: rings[0]!.areaM2, estimate: true };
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
