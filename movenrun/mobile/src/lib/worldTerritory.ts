/**
 * Worldwide territory view: the areas other players have closed, filtered to
 * the visible box. Pure and platform-free so the suite runs under plain Node.
 *
 * The server will return these areas from a bounded viewport query. Until it
 * exists, the screen feeds this function sample areas, and every frame that
 * shows them is marked Preview.
 */

export interface GeoBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface WorldArea {
  id: string;
  /** Short label for the area; no player name is shown until a player opts in. */
  label: string;
  /** Bounding box of the closed loop. */
  box: GeoBox;
  areaKm2: number;
  /** Colour slot from playerColors, so the same player keeps the same colour. */
  slot: number;
  /** The captured shape: an SVG path in a 0-100 square over `box`. Closed. */
  shape: string;
}

/** Most areas one viewport may return. Keeps a single request small. */
export const VIEWPORT_LIMIT = 200;

export function boxesIntersect(a: GeoBox, b: GeoBox): boolean {
  return a.minLat <= b.maxLat && a.maxLat >= b.minLat && a.minLng <= b.maxLng && a.maxLng >= b.minLng;
}

/**
 * Areas inside the viewport, largest first, capped at `limit`. Largest first
 * so a zoomed-out view shows the areas that matter most.
 */
export function viewportAreas(
  areas: readonly WorldArea[],
  viewport: GeoBox,
  limit: number = VIEWPORT_LIMIT,
): WorldArea[] {
  return areas
    .filter((area) => boxesIntersect(area.box, viewport))
    .sort((a, b) => b.areaKm2 - a.areaKm2 || a.id.localeCompare(b.id))
    .slice(0, Math.max(0, limit));
}
