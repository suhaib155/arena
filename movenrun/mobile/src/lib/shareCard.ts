/**
 * What the share card says about the walk on it.
 *
 * Decided from the walk itself, never from what is left after the ends are
 * hidden: a whole block can lie inside the hidden area, and its card used to
 * tell the player's friends "Not enough movement".
 */
export type ShareCardRoute =
  /** A line to draw. */
  | "route"
  /** A real walk that lies entirely inside the hidden area. */
  | "hidden"
  /** An older walk: its route is no longer on the phone, only its numbers. */
  | "numbers"
  /** Nothing moved. */
  | "none";

export function shareCardRoute(card: {
  /** Null when no route is held. */
  heldRouteDrawable: boolean | null;
  visiblePoints: number;
  distanceMeters: number;
}): ShareCardRoute {
  if (card.heldRouteDrawable === null) return card.distanceMeters > 0 ? "numbers" : "none";
  if (!card.heldRouteDrawable) return "none";
  return card.visiblePoints > 1 ? "route" : "hidden";
}

export const SHARE_CARD_STATUS: Record<ShareCardRoute, string> = {
  route: "Route complete",
  hidden: "Route complete",
  numbers: "Walk saved",
  none: "Not enough movement",
};

export const SHARE_CARD_SLOT: Record<Exclude<ShareCardRoute, "route">, string> = {
  hidden: "Route kept private.",
  numbers: "The next move is yours.",
  none: "The next move is yours.",
};
