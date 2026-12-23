import { memo, useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { LOOP_LAST_FRAME } from "@/lib/loopFilm";
import { colors, spacing, type } from "@/theme";
import { ConfettiBurst } from "./ConfettiBurst";
import { LoopFilm, useLoopFrames } from "./LoopFilm";

const FRAME_MS = 46;
/** The block lands on the last frame; the words and the paper follow it. */
const LANDED_MS = LOOP_LAST_FRAME * FRAME_MS;

/**
 * The loop-closed moment: the walk is drawn round the block, the block fills
 * and lifts, then the words land with a burst of paper. The caller shows it
 * only when a loop shape was rebuilt from the recorded path, so the moment
 * never celebrates something that did not happen. The words say what
 * happened; the motion is decoration.
 */
export const LoopClosedCelebration = memo(function LoopClosedCelebration({ areaLabel, size = 250 }: { areaLabel: string; size?: number }) {
  const reducedMotion = useReducedMotion();
  const frame = useLoopFrames({ frameMs: FRAME_MS });
  const words = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    words.setValue(0);
    const run = Animated.timing(words, {
      toValue: 1,
      delay: reducedMotion ? 0 : LANDED_MS - 120,
      duration: reducedMotion ? 200 : 420,
      easing: reducedMotion ? Easing.linear : Easing.out(Easing.back(1.7)),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [reducedMotion, words]);

  return (
    <View style={styles.root} accessible accessibilityRole="summary" accessibilityLabel={`Loop closed. ${areaLabel} inside your route.`}>
      <View>
        <LoopFilm frame={frame} size={size} />
        <ConfettiBurst delay={LANDED_MS - 60} />
      </View>
      <Animated.View
        style={[styles.words, {
          // The overshoot easing runs past 1; opacity must not.
          opacity: words.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp" }),
          transform: [{ scale: reducedMotion ? 1 : words.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
        }]}
      >
        <Text style={styles.title}>Loop closed</Text>
        <Text style={styles.detail}>{areaLabel} inside your route</Text>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  root: { alignItems: "center" },
  words: { alignItems: "center", marginTop: -spacing.md },
  title: { ...type.display, fontSize: 44, lineHeight: 48, letterSpacing: -1.4, color: colors.onNight, textAlign: "center" },
  detail: { ...type.body, fontSize: 17, lineHeight: 24, color: colors.onNightDim, textAlign: "center" },
});
