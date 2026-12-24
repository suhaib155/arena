/**
 * How the player said they like to move, asked once in the introduction and
 * kept on this phone only. It does one thing: it sizes the first loop the app
 * suggests. It changes no rule, reward or threshold.
 */
export type MoveStyle = "walk" | "run" | "both";

export const MOVE_STYLE_STORAGE_KEY = "movenrun-move-style-v1";

export const MOVE_STYLES: readonly { id: MoveStyle; label: string }[] = Object.freeze([
  { id: "walk", label: "Walk" },
  { id: "run", label: "Run" },
  { id: "both", label: "A bit of both" },
]);

export function readMoveStyle(raw: string | null): MoveStyle | null {
  return MOVE_STYLES.find((s) => s.id === raw)?.id ?? null;
}

/** The length of the first loop to suggest. */
export function firstLoopDistance(style: MoveStyle | null): string {
  if (style === "run") return "about 1.5 km";
  if (style === "both") return "about 1 km";
  return "about 600 m";
}

export interface FirstLoopProgress {
  moved: boolean;
  looped: boolean;
}

/** The two opening stamps, or null once both are earned. */
export function firstLoopProgress(input: { movementSessions: number; places: number }): FirstLoopProgress | null {
  const looped = input.places > 0;
  if (looped) return null;
  return { moved: input.movementSessions > 0, looped };
}
