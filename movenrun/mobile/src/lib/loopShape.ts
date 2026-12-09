/**
 * The shape and size of a closed loop, for the summary replay.
 *
 * ## Preview, never authority
 *
 * Everything here is derived on the phone from the phone's own fixes, through
 * the same shared sealing engine `sealPreview.ts` uses. The server recomputes
 * from verified evidence, and that answer is the one that counts. So the area
 * is always presented as a Preview, and nothing here claims, owns or keeps
 * ground.
 *
 * ## Privacy
 *
 * The ring is held in memory by the screen that asked for it and is never
 * written anywhere. What the replay draws is a normalised path in a unit box:
 * a shape with no coordinates, no scale and no bearing.
 *
 * Free of `react-native` imports so the rules are testable on plain Node.
 */
import { evaluateSealing } from "@movenrun/shared/sealing";
import type { SessionMetadata } from "@movenrun/shared/session";
import type { EvidenceStatus } from "@movenrun/shared/evidence";

import type { TrackPoint } from "./geo";

/** Mean Earth radius in metres (IUGG). */
const EARTH_RADIUS_M = 6_371_008.8;
const SQ_M_PER_KM2 = 1_000_000;

export interface LatLon {
  latitude: number;
  longitude: number;
}

/**
 * Area enclosed by a ring, in km².
 *
 * Projects onto a local equirectangular plane centred on the ring, then uses
 * the shoelace formula. For a walking loop (a few km across) the error is far
 * below GPS noise. The ring is treated as closed whether or not its last point
 * repeats its first.
 */
export function ringAreaKm2(ring: readonly LatLon[]): number {
  if (ring.length < 3) return 0;
  const lat0 = ring.reduce((sum, p) => sum + p.latitude, 0) / ring.length;
  const lon0 = ring.reduce((sum, p) => sum + p.longitude, 0) / ring.length;
  const k = (Math.PI / 180) * EARTH_RADIUS_M;
  const cos0 = Math.cos((lat0 * Math.PI) / 180);
  const xy = ring.map((p) => [(p.longitude - lon0) * k * cos0, (p.latitude - lat0) * k] as const);
  let twice = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i];
    const [x2, y2] = xy[(i + 1) % xy.length];
    twice += x1 * y2 - x2 * y1;
  }
  return Math.abs(twice) / 2 / SQ_M_PER_KM2;
}

/**
 * Area as the player reads it: two decimals below 1 km², one above.
 * Anything that rounds to zero says so rather than printing "0.00 km²".
 */
export function formatAreaKm2(km2: number): string {
  if (!Number.isFinite(km2) || km2 <= 0) return "0 km²";
  if (km2 < 0.005) return "< 0.01 km²";
  if (km2 < 1) return `${km2.toFixed(2)} km²`;
  return `${km2.toFixed(1)} km²`;
}

/**
 * A ring as an SVG path inside a `size` × `size` box, north up, aspect kept,
 * centred, with `pad` units of air on every side. No coordinates survive.
 */
export function ringToPath(ring: readonly LatLon[], size: number, pad = 8): string {
  if (ring.length < 2) return "";
  const drawn = thinRing(ring, MAX_DRAWN_POINTS);
  const lat0 = drawn.reduce((sum, p) => sum + p.latitude, 0) / drawn.length;
  const cos0 = Math.cos((lat0 * Math.PI) / 180);
  const xs = drawn.map((p) => p.longitude * cos0);
  const ys = drawn.map((p) => -p.latitude);
  return pathFromPlane(xs, ys, size, pad, true);
}

/**
 * Most points a drawn loop keeps. The shape sits in a box under 200 px wide,
 * so a few hundred points are indistinguishable from thousands, and a long
 * session must never hand the renderer a path of tens of thousands.
 */
export const MAX_DRAWN_POINTS = 240;

/** Every nth point, always keeping the first and the last. */
export function thinRing<T>(ring: readonly T[], max: number): T[] {
  if (ring.length <= max) return [...ring];
  const step = (ring.length - 1) / (max - 1);
  const out: T[] = [];
  for (let i = 0; i < max; i++) out.push(ring[Math.round(i * step)]);
  return out;
}

/** Shared by real rings and the teaching shapes below. */
function pathFromPlane(xs: number[], ys: number[], size: number, pad: number, close: boolean): string {
  /* Plain loops, not Math.min(...xs): spreading a long array can overflow. */
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < xs.length; i++) {
    if (xs[i] < minX) minX = xs[i];
    if (xs[i] > maxX) maxX = xs[i];
    if (ys[i] < minY) minY = ys[i];
    if (ys[i] > maxY) maxY = ys[i];
  }
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const scale = (size - pad * 2) / span;
  const offX = (size - (maxX - minX) * scale) / 2;
  const offY = (size - (maxY - minY) * scale) / 2;
  const parts = xs.map((x, i) => {
    const px = ((x - minX) * scale + offX).toFixed(1);
    const py = ((ys[i] - minY) * scale + offY).toFixed(1);
    return `${i === 0 ? "M" : "L"}${px} ${py}`;
  });
  return parts.join(" ") + (close ? " Z" : "");
}

/**
 * Approximate drawn length of a path in the same box, so a stroke-dash
 * animation can draw it from start to finish at a steady speed.
 */
export function pathLength(path: string): number {
  const nums = path.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  let length = 0;
  for (let i = 2; i + 1 < nums.length; i += 2) {
    length += Math.hypot(nums[i] - nums[i - 2], nums[i + 1] - nums[i - 1]);
  }
  if (path.endsWith("Z") && nums.length >= 4) {
    length += Math.hypot(nums[0] - nums[nums.length - 2], nums[1] - nums[nums.length - 1]);
  }
  return Math.ceil(length);
}

export interface FinishedLoop {
  /** The largest closed loop of the route, as points. In memory only. */
  ring: TrackPoint[];
  /** Its enclosed area. Preview. */
  areaKm2: number;
  /**
   * All closed loops together. Preview. When the route crossed itself, only
   * those crossing loops count; the finish-near-start ring is the whole route
   * and would contain them again.
   */
  totalAreaKm2: number;
  /** How many closed loops the route had. */
  loops: number;
}

/**
 * The loops a finished route closed, or null when it closed none or cannot be
 * evaluated (no provenance, unknown rules version). Null is "nothing to
 * replay", never a verdict on the session.
 */
export function finishedLoop(finished: {
  points: readonly TrackPoint[];
  session?: SessionMetadata;
  evidenceStatus?: EvidenceStatus;
}): FinishedLoop | null {
  if (!finished.session) return null;
  const evaluation = evaluateSealing({
    session: finished.session,
    points: finished.points,
    heldCells: null,
  });
  if (evaluation.status !== "evaluated") return null;
  const crossings: TrackPoint[][] = [];
  const homeRings: TrackPoint[][] = [];
  for (const event of evaluation.events) {
    const ring = finished.points.slice(event.startIndex, event.endIndex + 1);
    if (ring.length < 3) continue;
    if (event.closure.kind === "crossing") crossings.push(ring);
    /* A finish-near-start closure only counts when the full route was kept;
       the same rule `sealFinishedRoute` applies. */
    else if (event.closure.kind === "endpoints" && finished.evidenceStatus !== "capacity_limited") homeRings.push(ring);
  }
  /* Crossing loops are the loops the player felt close. The finish-near-start
     ring is the whole route, so it stands alone only when nothing crossed. */
  const rings = crossings.length > 0 ? crossings : homeRings;
  if (rings.length === 0) return null;
  const areas = rings.map(ringAreaKm2);
  let best = 0;
  for (let i = 1; i < areas.length; i++) if (areas[i] > areas[best]) best = i;
  return {
    ring: rings[best],
    areaKm2: areas[best],
    totalAreaKm2: areas.reduce((a, b) => a + b, 0),
    loops: rings.length,
  };
}

/* ── teaching shapes ─────────────────────────────────────────────────────── */

export type TeachingShape = "circle" | "block" | "outAndBack";

/**
 * Drawn examples for "How loops work". Abstract shapes, not anyone's route.
 * The out-and-back is the one that does not close, so it is an open path.
 */
export function teachingPath(shape: TeachingShape, size: number, pad = 10): { path: string; closed: boolean } {
  if (shape === "circle") {
    const n = 36;
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < n; i++) {
      /* A slightly irregular round loop, the way a real one looks. */
      const a = (i / n) * Math.PI * 2;
      const r = 1 + 0.08 * Math.sin(a * 3);
      xs.push(Math.cos(a) * r);
      ys.push(Math.sin(a) * r * 0.9);
    }
    return { path: pathFromPlane(xs, ys, size, pad, true), closed: true };
  }
  if (shape === "block") {
    const xs = [0, 1, 1, 0.55, 0.55, 0];
    const ys = [0, 0, 0.7, 0.7, 1, 1];
    return { path: pathFromPlane(xs, ys, size, pad, true), closed: true };
  }
  /* Out along a street and back along the same one, a lane apart so both
     legs show. It never crosses itself and never returns near enough. */
  const xs = [0, 0.3, 0.45, 0.75, 1, 0.86, 0.6, 0.45, 0.17];
  const ys = [1, 0.72, 0.5, 0.3, 0, 0.42, 0.62, 0.84, 1];
  return { path: pathFromPlane(xs, ys, size, pad, false), closed: false };
}
