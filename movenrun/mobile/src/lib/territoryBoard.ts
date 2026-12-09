/**
 * The territory board: who holds which loop in view, what just happened and
 * how your side is doing. Pure data, no React Native.
 *
 * Phase 1 runs on sample data built from real road loops (Jamia patch). The
 * live board will fill the same shapes from the server's viewport query.
 */
import { STREET_SCENES } from "./streetScenes";

export type Point = readonly [number, number];

/** Points of an SVG path made of M/L commands (Z closes, no curves). */
export function parsePathPoints(d: string): Point[] {
  const out: Point[] = [];
  const re = /[ML]\s*(-?\d+(?:\.\d+)?)[\s,]+(-?\d+(?:\.\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d)) !== null) out.push([Number(m[1]), Number(m[2])]);
  return out;
}

/** Area-weighted centre of a closed outline (falls back to the mean). */
export function centroid(points: readonly Point[]): Point {
  if (points.length === 0) return [0, 0];
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[(i + 1) % points.length];
    const cross = x0 * y1 - x1 * y0;
    a += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  if (Math.abs(a) < 1e-9) {
    const sx = points.reduce((s, p) => s + p[0], 0);
    const sy = points.reduce((s, p) => s + p[1], 0);
    return [sx / points.length, sy / points.length];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

/** The point of `points` closest to `target`. */
export function nearestPoint(points: readonly Point[], target: Point): Point {
  let best = points[0] ?? target;
  let bestD = Infinity;
  for (const p of points) {
    const d = (p[0] - target[0]) ** 2 + (p[1] - target[1]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export type BoardOwner = { kind: "you" } | { kind: "rival"; slot: number; crew: string };

export interface BoardArea {
  id: string;
  place: string;
  /** Closed outline along real roads, in the board's 0-100 box. */
  d: string;
  km2: number;
  metres: number;
  owner: BoardOwner;
  /** Hours of shield left after a rerun; 0 means open to steals. */
  shieldHours: number;
  /** The id of a rival area pressing on this one, if any. */
  contestedBy?: string;
  /** Centre of the outline, for labels and flags. */
  centre: Point;
}

export type AlertKind = "raid" | "nearby" | "shield" | "won" | "rank";

export interface BoardAlert {
  id: string;
  kind: AlertKind;
  text: string;
  /** Minutes ago, for the "5m" stamp. */
  ago: number;
}

export interface WarStats {
  heldKm2: number;
  areas: number;
  gainedKm2: number;
  lostKm2: number;
  rank: number;
  city: string;
}

export interface Board {
  roads: string;
  areas: readonly BoardArea[];
  alerts: readonly BoardAlert[];
  war: WarStats;
}

/** Your largest area: where the flag goes. */
export function flagArea(areas: readonly BoardArea[]): BoardArea | undefined {
  return areas
    .filter((a) => a.owner.kind === "you")
    .reduce<BoardArea | undefined>((best, a) => (!best || a.km2 > best.km2 ? a : best), undefined);
}

/** Where a contested area meets its rival: the point of yours nearest them. */
export function contestPoint(area: BoardArea, rival: BoardArea): Point {
  return nearestPoint(parsePathPoints(area.d), rival.centre);
}

export function heldKm2(areas: readonly BoardArea[]): number {
  return Math.round(areas.filter((a) => a.owner.kind === "you").reduce((s, a) => s + a.km2, 0) * 1000) / 1000;
}

/** "5m", "2h", "1d" */
export function agoLabel(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
}

const scene = STREET_SCENES.jamiaPatch;
const loopBy = (place: string) => {
  const loop = scene.loops.find((l) => l.place === place);
  if (!loop) throw new Error(`no sample loop ${place}`);
  return loop;
};

function area(id: string, place: string, owner: BoardOwner, shieldHours = 0, contestedBy?: string): BoardArea {
  const loop = loopBy(place);
  return {
    id,
    place,
    d: loop.d,
    km2: loop.km2,
    metres: loop.metres,
    owner,
    shieldHours,
    contestedBy,
    centre: centroid(parsePathPoints(loop.d)),
  };
}

const SAMPLE_AREAS: readonly BoardArea[] = [
  area("jamia", "Jamia", { kind: "you" }, 0, "zakir"),
  area("okhlavihar", "Okhla Vihar", { kind: "you" }, 6),
  area("zakir", "Zakir Nagar", { kind: "rival", slot: 0, crew: "Rival crew" }),
  area("nfc", "New Friends Colony", { kind: "rival", slot: 3, crew: "Rival crew" }),
];

/** Phase 1 sample board. Shapes are real; owners and events are samples. */
export const SAMPLE_BOARD: Board = {
  roads: scene.roads,
  areas: SAMPLE_AREAS,
  alerts: [
    { id: "a1", kind: "raid", text: "A rival run crossed your Jamia loop", ago: 4 },
    { id: "a2", kind: "nearby", text: "New loop closed 300 m from you", ago: 18 },
    { id: "a3", kind: "shield", text: "Okhla Vihar shield ends in 6 h", ago: 40 },
    { id: "a4", kind: "won", text: "You took back 0.04 km² in Zakir Nagar", ago: 95 },
    { id: "a5", kind: "rank", text: "You moved up to #14 in Delhi", ago: 180 },
  ],
  war: {
    heldKm2: heldKm2(SAMPLE_AREAS),
    areas: SAMPLE_AREAS.filter((a) => a.owner.kind === "you").length,
    gainedKm2: 0.12,
    lostKm2: 0.04,
    rank: 14,
    city: "Delhi",
  },
};

/** Re-fit an outline into a `size` square with `pad` margin, for the replay. */
export function fitPath(d: string, size: number, pad = 10): string {
  const pts = parsePathPoints(d);
  if (pts.length === 0) return "";
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY, 1e-6);
  const k = (size - pad * 2) / span;
  const ox = pad + (size - pad * 2 - (Math.max(...xs) - minX) * k) / 2;
  const oy = pad + (size - pad * 2 - (Math.max(...ys) - minY) * k) / 2;
  return (
    pts
      .map((p, i) => `${i === 0 ? "M" : "L"}${(ox + (p[0] - minX) * k).toFixed(1)} ${(oy + (p[1] - minY) * k).toFixed(1)}`)
      .join(" ") + " Z"
  );
}
