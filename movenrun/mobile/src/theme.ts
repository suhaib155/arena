/**
 * MovenRun design tokens — "Field".
 *
 * Calm and editorial: warm paper background, serif display type, one deep
 * green for actions, tonal surfaces with hairlines instead of heavy shadows.
 * The bright brand hues stay for the map and small accents only.
 * Centralized so screens/components stay visually consistent.
 */
import { Platform, type TextStyle, type ViewStyle } from "react-native";

/** The raw Daylight Cartography palette. Prefer the semantic `colors` map in
 *  screens; reach for the palette when a token is brand-specific (hex zone
 *  states, Locked MOVE gold, Deed violet, …). */
export const palette = {
  morningWhite: "#F8FAF7",
  cloudCard: "#FFFFFF",
  mistPanel: "#F1F6F3",
  paleSky: "#EAF6FF",
  deepInk: "#111827",
  softGraphite: "#667085",
  silverTrail: "#A3AAB8",
  baseBlue: "#246BFE",
  pulseGreen: "#18C987",
  voltMint: "#58F2B3",
  heatCoral: "#FF6B4A",
  moveGold: "#F7B955",
  deedViolet: "#7657FF",
  rivalRed: "#EF4444",
  dustGray: "#D0D5DD",
} as const;

/** Semantic colors. Key names are kept from the previous (dark) theme so all
 *  existing call sites keep compiling; the values are Daylight Cartography. */
export const colors = {
  /** Warm paper, not pure white: calmer on the eye and on OLED. */
  bg: "#F6F5F0",
  surface: palette.cloudCard,
  /** One tonal step down from the page, for quiet grouped sections. */
  surfaceAlt: "#EEECE5",
  border: "#E3E0D7",
  /** Deep forest green: the one action colour. 6.5:1 with white text. */
  primary: "#0F6B4B",
  primaryDim: "#E2EEE7",
  accent: palette.pulseGreen,
  danger: palette.rivalRed,
  warning: palette.moveGold,
  text: "#1B1A17",
  textDim: "#6A675F",
  textFaint: "#9E9A90",
} as const;

/** Hex-zone state colors, shared by the territory preview + the future map. */
export const zoneColors = {
  owned: palette.pulseGreen,
  contested: palette.heatCoral,
  deed: palette.deedViolet,
  unclaimed: palette.dustGray,
} as const;

export const categoryColor: Record<string, string> = {
  Cardio: palette.heatCoral,
  Mobility: palette.pulseGreen,
  Strength: palette.moveGold,
  Mindful: palette.deedViolet,
};

export const difficultyColor: Record<string, string> = {
  Easy: palette.pulseGreen,
  Medium: palette.moveGold,
  Hard: palette.heatCoral,
};

/**
 * Gradient endpoint tokens. `expo-linear-gradient` is intentionally NOT a
 * dependency yet — components use the first stop as a solid fill today, and a
 * follow-up PR can switch to real gradients without retouching screens.
 */
export const gradients = {
  cta: [palette.baseBlue, palette.deedViolet],
  xp: [palette.pulseGreen, palette.voltMint],
  reward: [palette.moveGold, palette.heatCoral],
  /** Onboarding and "how it works" backdrop: pale sky fading into the page. */
  sky: [palette.paleSky, palette.morningWhite],
  /** Page washes from the reels: lavender for rewards, mint for movement. */
  lavender: ["#EEEAFF", palette.morningWhite],
  mint: ["#E3F7EE", palette.morningWhite],
} as const;

/**
 * One colour per player for the coloured-areas map (not used by any screen yet).
 *
 * The player is always Pulse Green. Everyone else takes the next slot in a
 * fixed order, so a map reads the same on every phone. Rival Red is never a
 * player colour: red is reserved for alerts. Fill alphas are low because the
 * street map underneath has to stay readable.
 */
export const playerColors = {
  you: { color: palette.pulseGreen, fillAlpha: 0.4, edgeWidth: 3 },
  slots: [
    { color: palette.baseBlue, fillAlpha: 0.35, edgeWidth: 2 },
    { color: palette.heatCoral, fillAlpha: 0.35, edgeWidth: 2 },
    { color: palette.moveGold, fillAlpha: 0.4, edgeWidth: 2 },
    { color: palette.deedViolet, fillAlpha: 0.35, edgeWidth: 2 },
  ],
} as const;

/** Dark surfaces for night sessions and reward moments (next round). */
export const night = {
  bg: "#060D10",
  surface: "#0F1A1F",
  line: "#22313A",
  text: palette.morningWhite,
  textDim: "rgba(255,255,255,0.62)",
} as const;

/** Basemap colours for a muted real map (light). Used by the next map round. */
/** The territory board: a quiet paper map so coloured areas carry the
 *  picture. Roads are white lines on warm land, like a printed city map. */
export const boardColors = {
  land: "#ECE9E1",
  road: "#FFFFFF",
  roadEdge: "#DCD8CD",
  label: "#8C887E",
  shield: "#0F6B4B",
  contested: palette.heatCoral,
  scrim: "rgba(27,26,23,0.55)",
} as const;

export const mapColors = {
  land: "#F4F6F3",
  road: "#CBD4CE",
  roadActive: "#0E9F69",
  water: "#DCEBF5",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  /** Air above a single hero number. */
  xxxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

/* ── Shape & interaction rules ────────────────────────────────────────────
 * Defined in `lib/shape.ts` (platform-free, so the rules are unit-testable)
 * and re-exported here so screens keep importing everything from `@/theme`. */
export {
  avatar,
  ICON_TILE_RATIO,
  iconTile,
  MIN_TOUCH_TARGET,
  pressFade,
  PRESSED_OPACITY,
  tileRadius,
} from "./lib/shape";
import { selectionRing as selectionRingRaw } from "./lib/shape";

/* ── Colour roles ─────────────────────────────────────────────────────────
 * `palette` above is the brand: hues tuned to be vivid on a white page. It is
 * not a text palette — `pulseGreen` on white is 2.16:1. `lib/tone.ts` owns the
 * readable `ink` variants, the opaque `tint` fills, and the one soft-tint
 * alpha; it is platform-free so the contrast floor is testable off-device.
 * Re-exported here so screens keep a single `@/theme` import. */
export {
  canvas,
  hairline,
  HAIRLINE_ALPHA,
  ink,
  SOFT_TINT_ALPHA,
  softTint,
  STRONG_TINT_ALPHA,
  strongTint,
  tints,
} from "./lib/tone";
export type { InkName, TintName, Tone, ToneName } from "./lib/tone";
import { buildTones } from "./lib/tone";

/**
 * Status role → the paints that status needs.
 *
 * The brand hues come from `palette`; the pairing rules come from `lib/tone`.
 * Screens that used to declare a private `{ urgent, caution, success }` map
 * read from here instead, so a state cannot be one green on one screen and a
 * different green on the next.
 */
export const tones = buildTones({
  positive: palette.pulseGreen,
  caution: palette.moveGold,
  urgent: palette.heatCoral,
  info: palette.baseBlue,
  deed: palette.deedViolet,
  neutral: palette.silverTrail,
});

/** Selection outline in the brand colour. See `lib/shape.ts`. */
export function selectionRing(selected: boolean, color: string = colors.primary): ViewStyle {
  return selectionRingRaw(selected, color);
}

/** Soft layered shadows (iOS) with matched Android elevation. Spread onto a
 *  view style: `{ ...shadows.card }`. */
export const shadows = {
  /** Resting glass card. */
  card: {
    shadowColor: "#1B1A17",
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  } satisfies ViewStyle,
  /** Floating elements: tab bar, hero card, footers. */
  float: {
    shadowColor: "#1B1A17",
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  } satisfies ViewStyle,
} as const;

/** Colored glow for primary CTAs and reward moments. */
export function glow(color: string): ViewStyle {
  return {
    shadowColor: color,
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  };
}

/**
 * Typography scale.
 *
 * Bundled Sora establishes mission/level identity; Plus Jakarta Sans handles
 * body and controls. Technical monospace remains the platform's existing face.
 */
export const type = {
  /** Hero numerals and wordmark moments. (Sora target) */
  display: {
    fontFamily: "Newsreader_500Medium",
    fontSize: 34,
    lineHeight: 40,
    fontWeight: "500",
    letterSpacing: -0.6,
    color: colors.text,
  } satisfies TextStyle,
  /** Screen titles. (Sora target) */
  title: {
    fontFamily: "Newsreader_500Medium",
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "500",
    letterSpacing: -0.3,
    color: colors.text,
  } satisfies TextStyle,
  /** Card titles / section headings. */
  heading: {
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "600",
    letterSpacing: -0.1,
    color: colors.text,
  } satisfies TextStyle,
  /** Body copy. (Plus Jakarta Sans target) */
  body: {
    fontFamily: "PlusJakartaSans_400Regular",
    fontSize: 15,
    lineHeight: 21,
    color: colors.textDim,
  } satisfies TextStyle,
  /** Supporting captions and labels. */
  caption: {
    fontFamily: "PlusJakartaSans_400Regular",
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.textDim,
  } satisfies TextStyle,
  /** Tiny uppercase kickers. */
  kicker: {
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: colors.textFaint,
  } satisfies TextStyle,
  /** The one big number on a screen ("2.47 km", "9 days"). */
  hero: {
    fontFamily: "Newsreader_400Regular",
    fontSize: 48,
    lineHeight: 56,
    fontWeight: "400",
    letterSpacing: -1.2,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  } satisfies TextStyle,
  /** Distance, area, XP and scores. Tabular, so count-ups do not jitter. */
  stat: {
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.6,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  } satisfies TextStyle,
  /** Uppercase eyebrow in the numeric face ("HOW LOOPS WORK", "REPLAY"). */
  label: {
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: colors.textDim,
  } satisfies TextStyle,
  /** Route stats, coordinates, counts. (Space Grotesk target) */
  mono: {
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace" }),
    fontSize: 13,
    letterSpacing: 0.2,
    color: colors.textDim,
  } satisfies TextStyle,
} as const;

/** Animation timing tokens. Springy and premium — nothing should snap. */
export const motion = {
  /** Press feedback. */
  fast: 120,
  /** Card entrances. */
  base: 300,
  /** Reward / celebration moments. */
  slow: 700,
  /** Soft-overshoot spring for pops and presses (Animated.spring config). */
  spring: { friction: 7, tension: 65, useNativeDriver: true },
  /**
   * Named durations, in ms. One set for the whole app, so every screen moves
   * with the same rhythm.
   */
  duration: {
    instant: 100,
    quick: 200,
    base: 350,
    calm: 600,
    count: 1400,
    draw: 2200,
  },
  /**
   * Cubic-bezier control points. Feed them to `Easing.bezier(...)`; they are
   * numbers here so this file stays free of animation imports.
   */
  easing: {
    /** Default for anything entering. */
    out: [0.33, 1, 0.68, 1],
    /** Camera moves, page pushes. */
    inOut: [0.65, 0, 0.35, 1],
    /** Fast settle: counters, sheet snaps. */
    outExpo: [0.16, 1, 0.3, 1],
    /** Chips, badges, XP pop: a small overshoot. */
    back: [0.34, 1.45, 0.64, 1],
  },
} as const;
