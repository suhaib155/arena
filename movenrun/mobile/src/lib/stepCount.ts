/**
 * Step count for one movement session: the pure rules.
 *
 * The phone's step counter gives the server one extra fact to check a run
 * against: a fake location app on a phone that is lying still draws a route
 * with almost no steps behind it. Only ONE number ever leaves the phone, the
 * total for the session. No raw accelerometer readings, no timings, no step
 * cadence.
 *
 * The native side (`services/stepCounter.ts`) feeds this module; everything
 * here is plain data in, plain data out, so it is tested off-device.
 */

/** Highest step count the server accepts for one session (it refuses more). */
export const MAX_SESSION_STEPS = 200_000;

/** What travels with a run. */
export interface MotionSummary {
  steps: number;
}

/** A whole number of steps the server will accept, or null. */
export function sanitizeSteps(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  if (value < 0 || value > MAX_SESSION_STEPS) return null;
  return value;
}

/**
 * What one session's counter says at Finish.
 *
 *  - Not watching (no motion access, no step sensor, demo route): null, and
 *    the run goes without a step count. The server never holds that against
 *    a run.
 *  - Watching: the latest total the sensor reported, or 0 when it reported
 *    nothing at all. A step sensor that is registered and running reports
 *    within a few steps of someone walking, so silence for a whole session
 *    means the phone did not walk. That is exactly the case the check exists
 *    for, so it must not be sent as "unknown".
 */
export function sessionSteps(counter: { watching: boolean; latest: number | null }): number | null {
  if (!counter.watching) return null;
  return sanitizeSteps(counter.latest ?? 0);
}

/** The `motion` field for a run, or nothing. */
export function toMotion(steps: number | null | undefined): MotionSummary | undefined {
  const clean = sanitizeSteps(steps);
  return clean === null ? undefined : { steps: clean };
}

/* ── the one-time ask ─────────────────────────────────────────────────────── */

/** Install-scoped record that the app already asked for motion access. It
 *  holds a version and nothing else: no account, no answer, no time. */
export const MOTION_ASK_STORAGE_KEY = "movenrun-motion-ask-v1";
export const MOTION_ASK_RECORD = "asked";

export type MotionPermission = "granted" | "denied" | "undetermined";

/**
 * Ask once, right after a player first signs up or signs in, and never again.
 *
 * Not during account choice or the intro (the first-run guards keep those
 * free of permission prompts), not for a local beta player who has no
 * account to send runs to, and not when the phone already has an answer.
 * A player who says no can still run; their runs simply carry no step count,
 * and they can change it later in the phone's settings.
 */
export function shouldAskMotion(input: {
  signedIn: boolean;
  askedBefore: boolean;
  permission: MotionPermission;
  available: boolean;
}): boolean {
  return input.signedIn && !input.askedBefore && input.available && input.permission === "undetermined";
}

export function readMotionAsked(raw: string | null): boolean {
  return raw === MOTION_ASK_RECORD;
}
