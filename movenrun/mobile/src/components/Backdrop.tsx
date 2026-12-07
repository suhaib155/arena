import { memo, useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";

import { gradients, night, palette } from "@/theme";

export type BackdropTone = "sky" | "lavender" | "mint" | "plain" | "night";

const TONES: Record<Exclude<BackdropTone, "plain">, { top: string; bottom: string; blobA: string; blobB: string; alpha: number }> = {
  sky: { top: palette.paleSky, bottom: palette.morningWhite, blobA: palette.baseBlue, blobB: palette.pulseGreen, alpha: 0.1 },
  lavender: { top: gradients.lavender[0], bottom: palette.morningWhite, blobA: palette.deedViolet, blobB: palette.baseBlue, alpha: 0.12 },
  mint: { top: gradients.mint[0], bottom: palette.morningWhite, blobA: palette.pulseGreen, blobB: palette.voltMint, alpha: 0.14 },
  night: { top: night.surface, bottom: night.bg, blobA: palette.pulseGreen, blobB: palette.baseBlue, alpha: 0.12 },
};

/**
 * The page behind every screen: a soft vertical wash with two blurred colour
 * blobs off-centre, the look of the d-series reels. Drawn once with SVG
 * gradients (no blur filter, no animation), so it costs nothing per frame.
 */
function BackdropView({ tone = "sky" }: { tone?: BackdropTone }) {
  /* Unique gradient ids: on web they become document-wide DOM ids. */
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  if (tone === "plain") return null;
  const t = TONES[tone];
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`wash-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={t.top} />
            <Stop offset="0.62" stopColor={t.bottom} />
          </LinearGradient>
          <RadialGradient id={`blobA-${uid}`} cx="0.92" cy="0.06" rx="0.62" ry="0.3">
            <Stop offset="0" stopColor={t.blobA} stopOpacity={t.alpha} />
            <Stop offset="1" stopColor={t.blobA} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`blobB-${uid}`} cx="0.04" cy="0.38" rx="0.55" ry="0.26">
            <Stop offset="0" stopColor={t.blobB} stopOpacity={t.alpha * 0.8} />
            <Stop offset="1" stopColor={t.blobB} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#wash-${uid})`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#blobA-${uid})`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#blobB-${uid})`} />
      </Svg>
    </View>
  );
}

export const Backdrop = memo(BackdropView);
