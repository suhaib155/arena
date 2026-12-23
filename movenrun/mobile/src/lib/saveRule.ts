/** Minimum to count as a real session (avoids junk saves). */
export function isSaveable(distanceM: number, durationMs: number): boolean {
  return distanceM >= 200 || durationMs >= 5 * 60_000;
}
