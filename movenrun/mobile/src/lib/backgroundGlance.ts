/**
 * A short look away from the live screen.
 *
 * MovenRun records only while it is open on the screen, so every trip to the
 * background used to break the route, and one message read halfway round the
 * block was enough to keep a loop from ever closing. A glance is different
 * from a gap: it is over in seconds, and one ordinary step joins its two sides.
 * A longer spell, or a step no walker or runner makes, is still a break.
 *
 * The spell is timed by the session clock from leaving to coming back, not from
 * fix to fix: a player who stops to read gets no new fix until walking again.
 * What happens after the return is ordinary recording, with its own limits.
 *
 * The spell itself stays in the session's gap record either way.
 */

/** Longest time away that still counts as a glance. */
export const MAX_GLANCE_MS = 45_000;
/** Fastest join across a glance: a fast run, not a vehicle. */
export const MAX_GLANCE_SPEED_MPS = 5;

/** Whether the time away was too long to be a glance. A time that cannot be right is not a glance. */
export function awayTooLong(awayMs: number): boolean {
  return !(awayMs >= 0 && awayMs <= MAX_GLANCE_MS);
}

/** Whether the first accepted step after a glance is one a person on foot makes. */
export function joinsAcrossGlance(stepMeters: number, fromMs: number, toMs: number): boolean {
  const seconds = (toMs - fromMs) / 1000;
  return seconds > 0 && stepMeters / seconds <= MAX_GLANCE_SPEED_MPS;
}
