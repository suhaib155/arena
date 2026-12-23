/** Local calendar day key, e.g. "2026-06-04". Uses local time (not UTC), so day
 *  boundaries match the user's wall clock. Used for streaks + completed-today. */
export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Backwards-compatible alias. Prefer {@link getLocalDateKey} in new code. */
export const dayKey = getLocalDateKey;

/** Whole-day difference between two day keys (b - a). */
export function daysBetween(a: string, b: string): number {
  const da = new Date(`${a}T00:00:00`).getTime();
  const db = new Date(`${b}T00:00:00`).getTime();
  return Math.round((db - da) / 86_400_000);
}

/**
 * The streak as it stands today. The stored number only changes when something
 * is completed, so after a missed day it is a memory, not a streak.
 */
export function currentStreak(streak: number, lastActiveDay: string | null, today: string = getLocalDateKey()): number {
  return lastActiveDay !== null && daysBetween(lastActiveDay, today) <= 1 ? streak : 0;
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * When an activity happened, as a player reads it in a list.
 *
 * Relative while it is recent ("just now", "5m ago", "3h ago", "2d ago"). From
 * seven days on, a date ("14 Nov", or "14 Nov 2025" in another year): "23d ago"
 * makes a player count backwards to find the day they want.
 */
export function activityTimeLabel(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  const diff = now.getTime() - at.getTime();
  if (!Number.isFinite(diff)) return "";
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  const label = `${at.getDate()} ${SHORT_MONTHS[at.getMonth()]}`;
  return at.getFullYear() === now.getFullYear() ? label : `${label} ${at.getFullYear()}`;
}
