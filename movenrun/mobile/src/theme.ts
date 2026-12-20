/**
 * MovenRun design tokens — “Routes”.
 *
 * Warm ivory page, white cards, near-black text, forest-green actions, mint
 * washes and a bright green for progress. `baseBlue` and the other hues stay
 * for informational and deferred-feature surfaces; they are no longer the
 * brand. This is the native counterpart of the marketing site in
 * `movenrun/website/`.
 * Centralized so screens/components stay visually consistent.
 */
import { Platform, type TextStyle, type ViewStyle } from "react-native";

/** The raw Daylight Cartography palette. Prefer the semantic `colors` map in
 *  screens; reach for the palette when a token is brand-specific (hex zone
 *  states, Locked MOVE gold, Deed violet, …). */
export const palette = {
  /** Routes system: warm ivory page, forest action, mint wash, bright progress. */
  ivory: "#F6F4F0",
  charcoal: "#1C1C19",
  forest: "#106C4D",
  mint: "#DCF7EC",
  progressGreen: "#1ED760",
  morningWhite: "#F6F4F0",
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
  surfaceAlt: "#EFEDE7",
  border: "#E6E2DA",
  primary: palette.forest,
  primaryDim: palette.mint,
  accent: palette.progressGreen,
  danger: palette.rivalRed,
  warning: palette.moveGold,
  text: palette.charcoal,
  textDim: palette.softGraphite,
  textFaint: palette.silverTrail,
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
  cta: [palette.forest, palette.forest],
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
    shadowColor: "#101828",
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  } satisfies ViewStyle,
  /** Floating elements: tab bar, hero card, footers. */
  float: {
    shadowColor: "#101828",
    shadowOpacity: 0.12,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 14 },
    elevation: 10,
  } satisfies ViewStyle,
} as const;

/** Colored glow for primary CTAs and reward moments. */
export function glow(color: string): ViewStyle {
  return {
    shadowColor: color,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  };
}

/**
 * Typography scale.
 *
 * Lora (bundled, OFL) carries titles and hero lines, the Routes field-guide
 * voice; Sora stays for card headings and numerals; Plus Jakarta Sans handles
 * body and controls. Technical monospace remains the platform's existing face.
 * Every bundled face is one file per weight, so these tokens never set
 * fontWeight: on Android a weight on a custom family makes React Native look
 * for a system font of that name and fall back to Roboto.
 */
/**
 * Bundled font files by role. A style that needs weight names the bold file
 * here instead of setting fontWeight, which Android cannot apply to a custom
 * family without falling back to Roboto.
 */
export const fonts = {
  regular: "PlusJakartaSans_400Regular",
  bold: "PlusJakartaSans_700Bold",
  heading: "Sora_700Bold",
  display: "Lora_700Bold",
} as const;

export const type = {
  /** Hero lines and wordmark moments. (Lora) */
  display: {
    fontFamily: "Lora_700Bold",
    fontSize: 30,
    lineHeight: 37,
    letterSpacing: -0.4,
    color: colors.text,
  } satisfies TextStyle,
  /** Screen titles. (Lora) */
  title: {
    fontFamily: "Lora_700Bold",
    fontSize: 23,
    lineHeight: 29,
    letterSpacing: -0.2,
    color: colors.text,
  } satisfies TextStyle,
  /** Card titles / section headings. */
  heading: {
    fontFamily: "Sora_700Bold",
    fontSize: 17,
    lineHeight: 23,
    letterSpacing: -0.2,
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
  /** Captions that need weight: the bold Jakarta file, never a synthetic weight. */
  captionStrong: {
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.textDim,
  } satisfies TextStyle,
  /** Tiny uppercase kickers. */
  kicker: {
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: colors.textFaint,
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
} as const;
