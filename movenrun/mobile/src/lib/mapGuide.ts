/**
 * The map guide: five small games that show how a walk turns into ground.
 *
 * Everything here is practice. Nothing is saved, no XP is given and no place
 * changes. What keeps it honest is that the practice place follows the real
 * rules: its strength starts, drops and comes back by the constants in
 * `lib/territory.ts`, and the land follows `lib/leveling.ts` and `lib/land.ts`.
 *
 * Pure: no React, no store, no I/O.
 */
import { LAND_STAGES } from "./land";
import { XP_PER_LEVEL } from "./leveling";
import { AT_RISK_DEFENSE, CAPTURE_DEFENSE, DEFEND_DEFENSE_GAIN, DEFENSE_DECAY_PER_DAY, HEALTH_LABEL } from "./territory";

export type GuideGame = "walk" | "read" | "pick" | "keep" | "grow";

export interface GuideStep {
  game: GuideGame;
  title: string;
  detail: string;
  /** What the heading says once the game has been played. */
  done: { title: string; detail: string };
}

export const GUIDE_STEPS: readonly GuideStep[] = [
  {
    game: "walk",
    title: "Drag to walk",
    detail: "On a real walk you just walk. The line follows every step.",
    done: { title: "Loop closed!", detail: "You met your own trail, so the ground inside turned green." },
  },
  {
    game: "read",
    title: "Read the map",
    detail: "Tap the three glowing dots.",
    done: { title: "That is the whole map", detail: "Four things to know, and you know them." },
  },
  {
    game: "pick",
    title: "Which walk wins?",
    detail: "Both are good walks. Only one brings back a place.",
    done: { title: "Round the block!", detail: "Go around something and come back to your trail." },
  },
  {
    game: "keep",
    title: "Keep it strong",
    detail: "A place loses strength every day. Skip a few and see.",
    done: { title: "Saved it!", detail: "One walk through your place brings its defense back up." },
  },
  {
    game: "grow",
    title: "Grow your land",
    detail: `Every ${XP_PER_LEVEL} XP is a new level, and each level adds something.`,
    done: { title: "Look at that", detail: "This is practice. Your own land grows with your real walks." },
  },
];

/* ── Read the map ─────────────────────────────────────────────────────────── */

export type MapSign = "start" | "trail" | "you";

/** The three things to find, in the order they are listed. `x` and `y` are
 *  shares of the picture's own width and height. */
export const MAP_SIGNS: readonly { sign: MapSign; label: string; meaning: string; x: number; y: number }[] = [
  { sign: "start", label: "Start", meaning: "Where you set off", x: 0.345, y: 0.632 },
  { sign: "trail", label: "Your trail", meaning: "Every step so far", x: 0.575, y: 0.595 },
  { sign: "you", label: "You", meaning: "Moves when you do", x: 0.69, y: 0.345 },
];

/** Shown by itself once all three are found. */
export const GROUND_SIGN = { label: "Your ground", meaning: "Green when a loop closes" } as const;

/* ── Which walk wins ground ───────────────────────────────────────────────── */

export type WalkChoice = "back" | "round";

export const WALK_CHOICES: readonly { choice: WalkChoice; label: string; answer: string; right: boolean }[] = [
  { choice: "back", label: "There and back", answer: "Earns XP, holds no ground", right: false },
  { choice: "round", label: "Round the block", answer: "Earns XP and a place", right: true },
];

/* ── Keep it strong ───────────────────────────────────────────────────────── */

export interface PracticePlace {
  defense: number;
  /** Days since the place was won. */
  day: number;
  /** It has dropped far enough to need a visit at least once. */
  wasAtRisk: boolean;
  /** It was visited after that, which is the point of the game. */
  saved: boolean;
}

export const NEW_PLACE: PracticePlace = { defense: CAPTURE_DEFENSE, day: 0, wasAtRisk: false, saved: false };

export function placeAtRisk(place: PracticePlace): boolean {
  return place.defense < AT_RISK_DEFENSE;
}

export function skipDay(place: PracticePlace): PracticePlace {
  const defense = Math.max(0, place.defense - DEFENSE_DECAY_PER_DAY);
  return { ...place, defense, day: place.day + 1, wasAtRisk: place.wasAtRisk || defense < AT_RISK_DEFENSE };
}

export function visitPlace(place: PracticePlace): PracticePlace {
  return { ...place, defense: Math.min(100, place.defense + DEFEND_DEFENSE_GAIN), saved: place.saved || placeAtRisk(place) };
}

export function placeLabel(place: PracticePlace): string {
  return placeAtRisk(place) ? HEALTH_LABEL.atRisk : HEALTH_LABEL.yours;
}

/** Which drawing the place shows: 3 is bright and flagged, 0 is bare. */
export function placeLook(place: PracticePlace): 0 | 1 | 2 | 3 {
  if (place.defense <= 0) return 0;
  if (placeAtRisk(place)) return 1;
  return place.defense < CAPTURE_DEFENSE ? 2 : 3;
}

/* ── Grow your land ───────────────────────────────────────────────────────── */

export const FULL_LAND_LEVEL = LAND_STAGES.length;

export function levelUp(level: number): number {
  return Math.min(FULL_LAND_LEVEL, level + 1);
}
