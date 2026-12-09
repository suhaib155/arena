import { memo, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";

import { colors, mapColors, palette, playerColors, radius, shadows, spacing } from "@/theme";
import { teachingPath } from "@/lib/loopShape";
import { FadeSlideIn, STAGGER_MS } from "./FadeSlideIn";
import { LoopShape } from "./LoopShape";
import { RingMeter } from "./RingMeter";

const STAGE = 240;

/** Rounded areas on a quiet street grid: what a few loops look like on the map. */
const AREAS = [
  { d: "M38 52 L112 40 L124 104 L54 118 Z", color: playerColors.you.color, alpha: playerColors.you.fillAlpha },
  { d: "M132 60 L200 70 L196 132 L140 120 Z", color: playerColors.slots[0].color, alpha: playerColors.slots[0].fillAlpha },
  { d: "M60 134 L130 128 L142 196 L72 204 Z", color: playerColors.slots[3].color, alpha: playerColors.slots[3].fillAlpha },
  { d: "M150 140 L204 148 L198 200 L152 196 Z", color: playerColors.you.color, alpha: playerColors.you.fillAlpha },
];
const ROADS = ["M0 46 H240", "M0 124 H240", "M0 200 H240", "M48 0 V240", "M132 0 V240", "M206 0 V240", "M0 10 L240 230"];

/**
 * The picture on each intro step. Decorative only: hidden from screen readers,
 * because the step's heading and body already say what it shows.
 */
function IntroVisualView({ kind }: { kind: "loop" | "map" | "rings" }) {
  const loop = useMemo(() => teachingPath("circle", STAGE - 40, 14), []);
  return (
    <View style={styles.stage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {kind === "loop" ? (
        <LoopShape path={loop.path} size={STAGE - 40} closed color={palette.pulseGreen} strokeWidth={6} delay={250} drawMs={1800} />
      ) : null}
      {kind === "map" ? (
        <Svg width={STAGE} height={STAGE}>
          <Rect x={0} y={0} width={STAGE} height={STAGE} fill={mapColors.land} />
          {ROADS.map((d) => (
            <Path key={d} d={d} stroke={mapColors.road} strokeWidth={5} fill="none" />
          ))}
          {AREAS.map((a) => (
            <Path key={a.d} d={a.d} fill={a.color} fillOpacity={a.alpha} stroke={a.color} strokeWidth={2.5} strokeLinejoin="round" />
          ))}
        </Svg>
      ) : null}
      {kind === "rings" ? (
        <View style={styles.rings}>
          <FadeSlideIn delay={0}>
            <RingMeter value="L4" progress={0.62} caption="Level" color={palette.moveGold} />
          </FadeSlideIn>
          <FadeSlideIn delay={STAGGER_MS}>
            <RingMeter value="7" progress={1} caption="Day streak" color={palette.heatCoral} />
          </FadeSlideIn>
          <FadeSlideIn delay={STAGGER_MS * 2}>
            <RingMeter value="12" progress={0.8} caption="Badges" color={palette.deedViolet} />
          </FadeSlideIn>
        </View>
      ) : null}
    </View>
  );
}

export const IntroVisual = memo(IntroVisualView);

const styles = StyleSheet.create({
  stage: {
    width: STAGE,
    height: STAGE,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    ...shadows.float,
  },
  rings: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.md, padding: spacing.md },
});
