/**
 * A short look away from the live screen.
 *
 * MovenRun records only while it is open on the screen, so every trip to the
 * background used to break the route, and one message read halfway round the
 * block was enough to keep a loop from ever closing. A glance is different
 * from a gap: the last fix before it and the first after it are seconds apart,
 * and one ordinary step joins them. Anything longer, or a step no walker or
 * runner makes, is still a break.
 *
 * The spell itself stays in the session's gap record either way.
 *
 * Pure: times come from the fixes, because the session clock stands still in
 * the background.
 */

/** Longest time between the fixes either side of a glance. */
export const MAX_GLANCE_MS = 45_000;
/** Fastest join across a glance: a fast run, not a vehicle. */
export const MAX_GLANCE_SPEED_MPS = 5;

/** Whether the time away, seen on the first fix after it, was too long to be a glance. */
export function awayTooLong(lastFixBeforeMs: number, firstFixAfterMs: number): boolean {
  if (!(lastFixBeforeMs > 0)) return true;
  const away = firstFixAfterMs - lastFixBeforeMs;
  return !(away >= 0 && away <= MAX_GLANCE_MS);
}

/** Whether the first accepted step after a glance is one a person on foot makes. */
export function joinsAcrossGlance(stepMeters: number, fromMs: number, toMs: number): boolean {
  const seconds = (toMs - fromMs) / 1000;
  return seconds > 0 && stepMeters / seconds <= MAX_GLANCE_SPEED_MPS;
}
