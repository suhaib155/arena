/**
 * MovenRun design tokens: “Your ground grows”.
 *
 * Three surfaces carry the app: a sandy ivory page, white slabs with a thick
 * bottom edge, and a deep forest “night” for the hero of each screen. One
 * bright green means “do this” and “you did this”; sun yellow is XP, coral is
 * the streak and anything at risk. The other hues stay for deferred-feature
 * surfaces and are not the brand.
 * Centralized so screens/components stay visually consistent.
 */
import type { TextStyle, ViewStyle } from "react-native";

/** The raw Daylight Cartography palette. Prefer the semantic `colors` map in
 *  screens; reach for the palette when a token is brand-specific (hex zone
 *  states, Locked MOVE gold, Deed violet, …). */
export const palette = {
  /** Sandy ivory page, forest text accents, mint wash, bright action green. */
  ivory: "#F8F4E9",
  charcoal: "#14231C",
  forest: "#106C4D",
  mint: "#DCF7EC",
  progressGreen: "#1ED760",
  /** Hero ground, its deeper shade (edges, wells) and its raised step. */
  night: "#0B3B2C",
  nightDeep: "#062A1E",
  /** The top edge of the painted night sky. */
  skyTop: "#052218",
  /** The painted sky a little lower, where a night page's hero begins under
   *  the system icons: the strip there takes this, so no edge shows. */
  skyStrip: "#082E21",
  /** The same strip above a tall hero, where the sky is still near its top. */
  skyStripTall: "#07281C",
  /** And above a short hero, where the sky has already grown lighter. */
  skyStripShort: "#093425",
  nightLift: "#14543F",
  /** XP and rewards, drawn as a fill. Text in this hue uses `ink.gold`. */
  sun: "#FFC83D",
  /** The edge under a coral-ink control. */
  emberDeep: "#7E2D1B",
  morningWhite: "#F8F4E9",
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
  bg: palette.ivory,
  surface: palette.cloudCard,
  surfaceAlt: "#F0EADA",
  border: "#EAE3D1",
  /** The thick bottom edge of a slab: one step darker than its border. */
  edge: "#E2D9C2",
  primary: palette.forest,
  primaryDim: palette.mint,
  /** The one action colour: face, label and the edge it stands on. */
  action: palette.progressGreen,
  onAction: "#05301F",
  actionEdge: "#12A347",
  /** Text on a night surface: full, supporting. */
  onNight: "#FFFFFF",
  onNightDim: "#B7DCCB",
  accent: palette.progressGreen,
  danger: palette.rivalRed,
  warning: palette.moveGold,
  text: palette.charcoal,
  textDim: "#5A6B62",
  textFaint: "#63726A",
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
  Mindful: palette.forest,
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
  cta: [palette.progressGreen, palette.progressGreen],
  xp: [palette.progressGreen, palette.voltMint],
  reward: [palette.moveGold, palette.heatCoral],
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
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
  info: palette.forest,
  deed: palette.deedViolet,
  neutral: palette.silverTrail,
});

/** Selection outline in the brand colour. See `lib/shape.ts`. Unselected, the
 *  reserved ring shows the slab's own edge colour. */
export function selectionRing(selected: boolean, color: string = colors.primary): ViewStyle {
  return selected ? selectionRingRaw(true, color) : { ...selectionRingRaw(false, color), borderColor: colors.edge };
}

/** How far a slab stands off the page, in points. */
export const EDGE = { card: 4, float: 5, button: 5 } as const;

/**
 * Card surfaces.
 *
 * A slab has a hairline all round and a thick bottom edge in the same colour,
 * so it reads as an object with a side. That replaces blurred shadows: Android
 * draws elevation as a grey smudge under a warm page, and the edge looks the
 * same on both platforms. Spread it onto a view style: `{ ...shadows.card }`.
 */
export const shadows = {
  /** Resting card. */
  card: {
    borderWidth: 1.5,
    borderBottomWidth: EDGE.card,
    borderColor: colors.edge,
  } satisfies ViewStyle,
  /** The one lifted element on a screen. */
  float: {
    borderWidth: 1.5,
    borderBottomWidth: EDGE.float,
    borderColor: colors.edge,
  } satisfies ViewStyle,
} as const;

/**
 * Typography.
 *
 * Bricolage Grotesque (bundled, OFL) carries titles, card headings and every
 * numeral: wide, heavy and a little hand-cut, so a score reads as a score.
 * Plus Jakarta Sans handles body and controls. There is no serif and no
 * monospace face; numbers line up through tabular figures instead.
 *
 * Every bundled face is one file per weight, so these tokens never set
 * fontWeight: on Android a weight on a custom family makes React Native look
 * for a system font of that name and fall back to Roboto. A style that needs
 * weight names the bold file here instead.
 */
export const fonts = {
  regular: "PlusJakartaSans_500Medium",
  bold: "PlusJakartaSans_700Bold",
  heading: "Bricolage_700Bold",
  display: "Bricolage_800ExtraBold",
} as const;

export const type = {
  /** Hero lines. One per screen. */
  display: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -0.9,
    color: colors.text,
  } satisfies TextStyle,
  /** Screen titles and section openers. */
  title: {
    fontFamily: fonts.display,
    fontSize: 25,
    lineHeight: 30,
    letterSpacing: -0.5,
    color: colors.text,
  } satisfies TextStyle,
  /** Card titles / section headings. */
  heading: {
    fontFamily: fonts.heading,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.2,
    color: colors.text,
  } satisfies TextStyle,
  /** Body copy. */
  body: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textDim,
  } satisfies TextStyle,
  /** Supporting captions and labels. */
  caption: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textDim,
  } satisfies TextStyle,
  /** Captions that need weight: the bold Jakarta file, never a synthetic weight. */
  captionStrong: {
    fontFamily: fonts.bold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textDim,
  } satisfies TextStyle,
  /** The short label above a title. Sentence case, no tracking. */
  kicker: {
    fontFamily: fonts.bold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primary,
  } satisfies TextStyle,
  /** Scores, counts and stats. */
  number: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
    fontVariant: ["tabular-nums"],
    color: colors.text,
  } satisfies TextStyle,
  /** Small figures that sit in a line of text. */
  mono: {
    fontFamily: fonts.bold,
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ["tabular-nums"],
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
} as const;
