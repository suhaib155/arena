/**
 * Why the server did not count a walk, in the player's words.
 *
 * The server's own reasons are written for a log ("Short route covers only 58 s
 * of continuous observation"). They are matched loosely and fall back to a
 * sentence that is true of every refusal, so a reworded reason never leaves the
 * player with nothing.
 */
const KEPT = "The walk stays in your history, but it adds no XP and does not count in your checked totals.";

const REASONS: readonly [RegExp, string][] = [
  [/too old to verify/i, "This walk was sent too late to be checked."],
  [/in the future|end time must be after|finished before|end before they begin|out of order|finite time range|non-monotonic|increasing time|outside the session|before the session|after the session/i,
    "The times in this walk did not add up. Check that your phone sets its date and time automatically."],
  [/exceeds 24 hours/i, "This walk was longer than 24 hours, so it could not be checked."],
  [/implausible speed/i, "Part of this walk was faster than a person moves on foot."],
  [/short route|too few/i, "This walk was too short to check with the GPS signal it had. Try an open street, or walk for ten minutes."],
  [/movement mode|rules version/i, "This version of the app records walks in a way the server does not know. Update the app if you can."],
  [/quality needs review/i, "The positions in this walk were too uncertain to check: GPS was weak, or part of it was too fast to be on foot."],
  [/accuracy/i, "GPS was too weak to check this walk. Try a more open street."],
];

export function refusalReason(reasons: readonly string[]): string {
  const all = reasons.join("\n");
  const found = REASONS.find(([pattern]) => pattern.test(all));
  return `${found ? found[1] : "This walk could not be checked."} ${KEPT}`;
}
