/**
 * The player's land: a small drawn world that grows with their level.
 *
 * It is a picture of the level they already have, not a new thing to own. It
 * is never placed on a map, never claims to be a real place, and nothing is
 * earned, lost or bought through it. The rule is one line: the stage is the
 * level, up to the last stage that has been drawn.
 */
export const LAND_STAGES: readonly { name: string; added: string }[] = [
  { name: "First flag", added: "your first flag" },
  { name: "Little grove", added: "a grove of trees" },
  { name: "Pond garden", added: "a pond and a bench" },
  { name: "First home", added: "a home with a red roof" },
  { name: "Bridge and stall", added: "a bridge and a chai stall" },
  { name: "Garden pavilion", added: "a pavilion" },
];

export type LandStage = 1 | 2 | 3 | 4 | 5 | 6;

/** Which drawing a level shows. Levels past the last stage keep the last one. */
export function landStage(level: number): LandStage {
  const whole = Number.isFinite(level) ? Math.floor(level) : 1;
  return Math.min(LAND_STAGES.length, Math.max(1, whole)) as LandStage;
}

export function landName(level: number): string {
  return LAND_STAGES[landStage(level) - 1].name;
}

/** What the next level adds to the drawing, or null once it is complete. */
export function nextLandAddition(level: number): string | null {
  const stage = landStage(level);
  return stage >= LAND_STAGES.length ? null : LAND_STAGES[stage].added;
}
