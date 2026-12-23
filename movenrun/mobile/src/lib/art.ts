/**
 * Names of the app's 3D icons, and the one table that decides which outline
 * glyph has a 3D counterpart. Platform-free, so the table is unit-testable;
 * `components/Art.tsx` owns the image files.
 *
 * Models such as `lib/tasks.ts` and `lib/seasonObjectives.ts` keep naming an
 * Ionicon for each thing they describe. Screens draw that thing in 3D whenever
 * a counterpart exists, so a shield is the same shield on every screen.
 */
export const ART_NAMES = [
  "bell", "bolt", "bars", "calendar", "cloud", "compass", "cup", "flag", "flame", "gear", "heart",
  "kettle", "lock", "lotus", "magnifier", "map", "mat", "passport", "person", "phone", "pin",
  "route", "shield", "shoe", "stairs", "stretch", "sun", "target",
] as const;

export type ArtName = (typeof ART_NAMES)[number];

const BY_ICON: Readonly<Record<string, ArtName>> = {
  albums: "cup",
  analytics: "bars",
  barbell: "kettle",
  body: "stretch",
  bookmark: "flag",
  calendar: "calendar",
  compass: "compass",
  disc: "target",
  eye: "magnifier",
  fitness: "heart",
  flag: "flag",
  flame: "flame",
  flash: "bolt",
  footsteps: "shoe",
  "id-card": "passport",
  "git-branch": "route",
  heart: "heart",
  layers: "stairs",
  leaf: "lotus",
  location: "pin",
  "lock-closed": "lock",
  map: "map",
  medal: "cup",
  navigate: "compass",
  notifications: "bell",
  people: "person",
  person: "person",
  "person-circle": "person",
  "phone-portrait": "phone",
  ribbon: "cup",
  search: "magnifier",
  settings: "gear",
  "share-social": "route",
  shield: "shield",
  "shield-checkmark": "shield",
  "shield-half": "shield",
  sunny: "sun",
  time: "calendar",
  "trending-up": "stairs",
  trophy: "cup",
  walk: "shoe",
};

/** The 3D counterpart of an Ionicon, or null when it stays a plain glyph. */
export function artForIcon(icon: string): ArtName | null {
  return BY_ICON[icon.replace(/-(outline|sharp)$/, "")] ?? null;
}
