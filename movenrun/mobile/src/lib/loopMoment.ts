import { distanceMeters, type TrackPoint } from "./geo";
import type { FinishedSeal } from "./sealPreview";

/** What closed, in the order the summary would rather say it. */
export type LoopMoment = "shape" | "crossed" | "home";

/**
 * Which loop-closed moment a finished route earned, or null for none.
 *
 * Presentation only. What a route captures is decided by the sealing rules, and
 * this never widens them. It is narrower in one place: a short straight walk
 * can end inside the start radius without going round anything, so coming home
 * is celebrated only when the walk was much longer than the gap it ended with.
 */
export function loopMoment({ seal, hasShape, points, distanceM }: {
  seal: FinishedSeal | null;
  /** The recorded path itself drew a closed shape, which the map fills. */
  hasShape: boolean;
  points: readonly TrackPoint[];
  distanceM: number;
}): LoopMoment | null {
  if (hasShape) return "shape";
  if (!seal?.sealed) return null;
  if (seal.cameHome && points.length > 1) {
    const gapM = distanceMeters(points[0], points[points.length - 1]);
    if (distanceM >= gapM * 3) return "home";
  }
  return seal.loops > 0 ? "crossed" : null;
}
