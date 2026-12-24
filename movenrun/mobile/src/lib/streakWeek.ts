import { getLocalDateKey } from "./date";

export interface StreakDay {
  key: string;
  /** One-letter weekday, for the strip. */
  letter: string;
  /** Full weekday, for screen readers. */
  weekday: string;
  /** Something was completed on this local day. */
  done: boolean;
  isToday: boolean;
}

const LETTERS = ["S", "M", "T", "W", "T", "F", "S"] as const;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/**
 * The last seven local days, oldest first, marked from real history.
 *
 * A day counts when anything was completed on it, which is the same rule the
 * store's streak uses, so the strip can never disagree with the number beside
 * it. A missed day is simply empty; nothing here predicts or fills in a day.
 */
export function streakWeek(history: readonly { completedAt: string }[], now: Date = new Date()): StreakDay[] {
  const done = new Set(history.map((rec) => getLocalDateKey(new Date(rec.completedAt))));
  const todayKey = getLocalDateKey(now);
  return Array.from({ length: 7 }, (_, i) => {
    // Noon keeps a daylight-saving change from moving the date.
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i), 12);
    const key = getLocalDateKey(day);
    return { key, letter: LETTERS[day.getDay()], weekday: WEEKDAYS[day.getDay()], done: done.has(key), isToday: key === todayKey };
  });
}
