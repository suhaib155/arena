/**
 * The streak as a week of days, Monday to Sunday.
 *
 * Built only from what the store already keeps: the streak count and the last
 * day something was completed. A run of `streak` days ending on
 * `lastActiveDay` is a fact about the past, so those days stay filled even
 * after the streak breaks. Nothing here is a reminder, a warning or a
 * countdown: a missed day is shown as an empty dot, never in red.
 *
 * Free of `react-native` imports so it is testable on plain Node.
 */
import { daysBetween } from "./date";

export type StreakDayState = "done" | "today" | "missed" | "upcoming";

export interface StreakDay {
  /** Single-letter weekday, M to S. */
  letter: string;
  state: StreakDayState;
  /** Spoken form, e.g. "Monday, done". */
  label: string;
}

const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SPOKEN: Record<StreakDayState, string> = {
  done: "moved",
  today: "today",
  missed: "no move",
  upcoming: "coming up",
};

function keyFor(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** The current Monday-to-Sunday week, with each day's state. */
export function streakWeek(streak: number, lastActiveDay: string | null, today: string): StreakDay[] {
  const todayDate = new Date(`${today}T00:00:00`);
  /* getDay(): Sunday 0 … Saturday 6. Shift so Monday is 0. */
  const offset = (todayDate.getDay() + 6) % 7;
  const run = Math.max(0, Math.floor(streak));
  return LETTERS.map((letter, i) => {
    const day = new Date(todayDate);
    day.setDate(todayDate.getDate() - offset + i);
    const key = keyFor(day);
    let state: StreakDayState;
    const sinceLast = lastActiveDay === null ? null : daysBetween(key, lastActiveDay);
    /* A last-active day in the future (a clock that moved) fills nothing ahead of today. */
    const inRun = sinceLast !== null && sinceLast >= 0 && sinceLast < run && daysBetween(today, key) <= 0;
    if (inRun) state = "done";
    else if (key === today) state = "today";
    else if (daysBetween(today, key) > 0) state = "upcoming";
    else state = "missed";
    return { letter, state, label: `${NAMES[i]}, ${SPOKEN[state]}` };
  });
}

/** Days of this week already moved on (today counts once it is done). */
export function weekDoneCount(week: readonly StreakDay[]): number {
  return week.filter((d) => d.state === "done").length;
}
