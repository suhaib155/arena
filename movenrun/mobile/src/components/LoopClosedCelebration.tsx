import { memo, useEffect, useRef } from "react";
import { Animated, Easing, Image, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { palette, radius, spacing, type } from "@/theme";

/**
 * The loop-closed moment on the finish screen. Six stacked layers (glow, stamp
 * ring, loop mark, sparkles and two confetti scatters) grow in on a 960 ms
 * stagger; with Reduce Motion on they fade in together over 200 ms at rest
 * scale. The caller shows it only when a loop shape was rebuilt from the
 * recorded path, so the moment never celebrates something that did not happen.
 * The words say what happened; the motion is decoration.
 */
type Layer = {
  source: ImageSourcePropType;
  delay: number;
  duration: number;
  fromScale: number;
  easing: (t: number) => number;
};

const SETTLE = Easing.bezier(0.22, 0.61, 0.36, 1);
const SCATTER = Easing.bezier(0.25, 0.65, 0.33, 1);

const LAYERS: readonly Layer[] = [
  { source: require("../../assets/celebration/glow.png"), delay: 0, duration: 630, fromScale: 0.65, easing: SETTLE },
  { source: require("../../assets/celebration/stamp-ring.png"), delay: 65, duration: 440, fromScale: 1.22, easing: Easing.bezier(0.2, 0.92, 0.32, 1.1) },
  { source: require("../../assets/celebration/loop-mark.png"), delay: 145, duration: 475, fromScale: 0.56, easing: Easing.bezier(0.2, 0.86, 0.3, 1.06) },
  { source: require("../../assets/celebration/sparkles.png"), delay: 260, duration: 485, fromScale: 0.76, easing: SETTLE },
  { source: require("../../assets/celebration/confetti-a.png"), delay: 365, duration: 415, fromScale: 0.74, easing: SCATTER },
  { source: require("../../assets/celebration/confetti-b.png"), delay: 565, duration: 395, fromScale: 0.8, easing: SCATTER },
];

const REDUCED_FADE_MS = 200;
const ART_SIZE = 188;

export const LoopClosedCelebration = memo(function LoopClosedCelebration({ areaLabel }: { areaLabel: string }) {
  const reducedMotion = useReducedMotion();
  const progress = useRef(LAYERS.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    progress.forEach((v) => v.setValue(0));
    const run = Animated.parallel(
      LAYERS.map((layer, i) =>
        Animated.timing(progress[i], {
          toValue: 1,
          delay: reducedMotion ? 0 : layer.delay,
          duration: reducedMotion ? REDUCED_FADE_MS : layer.duration,
          easing: reducedMotion ? Easing.linear : layer.easing,
          useNativeDriver: true,
        }),
      ),
    );
    run.start();
    return () => run.stop();
  }, [progress, reducedMotion]);

  return (
    <View style={styles.card} accessible accessibilityRole="summary" accessibilityLabel={`Loop closed. ${areaLabel} inside your route.`}>
      <View style={styles.art} importantForAccessibility="no-hide-descendants">
        {LAYERS.map((layer, i) => (
          <Animated.View
            key={i}
            style={[
              StyleSheet.absoluteFill,
              {
                // The overshoot easings run past 1; opacity must not.
                opacity: progress[i].interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp" }),
                transform: [
                  {
                    scale: reducedMotion
                      ? 1
                      : progress[i].interpolate({ inputRange: [0, 1], outputRange: [layer.fromScale, 1] }),
                  },
                ],
              },
            ]}
          >
            <Image source={layer.source} style={styles.layer} resizeMode="contain" />
          </Animated.View>
        ))}
      </View>
      <Text style={styles.title}>Loop closed</Text>
      <Text style={styles.detail}>{areaLabel} inside your route</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    alignItems: "center",
    backgroundColor: palette.forest,
    borderRadius: radius.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
    overflow: "hidden",
  },
  art: { width: ART_SIZE, height: ART_SIZE },
  layer: { width: "100%", height: "100%" },
  title: { ...type.heading, fontSize: 20, color: palette.ivory, marginTop: -spacing.xs },
  detail: { ...type.body, fontSize: 14, color: palette.ivory, marginTop: 2 },
});
