/**
 * How much XP walking can still earn today.
 *
 * Every saved walk earns XP until the day's total reaches the limit, so a short
 * walk in the morning never makes an evening run worthless, and saving twice
 * never earns more than one very long walk would. The streak still moves once a
 * day; a place can be captured or strengthened once a day (`defendZones`).
 *
 * Counted on its own, because the lists of recent walks are cut to length. What
 * the server's check takes back is given back to the day: a walk that was
 * refused does not use it up.
 */
import { getLocalDateKey } from "./date";

/** The most XP walks can earn in one local day; also the most one walk earns. */
export const SESSION_XP_PER_DAY = 300;

/** What walks have earned on one local day. */
export interface WalkXpDay { day: string; earned: number }

export function sessionXpLeft(walks: WalkXpDay | null | undefined, today: string = getLocalDateKey()): number {
  return Math.max(0, SESSION_XP_PER_DAY - earnedOn(walks, today));
}

/** The day's count after `xp` more, or less when it is taken back. A new day starts from zero. */
export function addWalkXp(walks: WalkXpDay | null | undefined, day: string, xp: number): WalkXpDay {
  return { day, earned: Math.max(0, earnedOn(walks, day) + xp) };
}

/** 0 for another day, and for a stored count that is not a number. */
function earnedOn(walks: WalkXpDay | null | undefined, day: string): number {
  return walks?.day === day && Number.isFinite(walks.earned) ? Math.max(0, walks.earned) : 0;
}

/** One plain sentence for the summary, after saving. */
export function xpLeftSentence(left: number): string {
  return left > 0
    ? `You have ${left} XP left to earn today.`
    : `You have earned all ${SESSION_XP_PER_DAY} XP for today. More walks can still be saved and capture places.`;
}
