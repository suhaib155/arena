import { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { ConfettiBurst } from "@/components/ConfettiBurst";
import { Land } from "@/components/Land";
import { ProgressRing } from "@/components/ProgressRing";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { successFeedback, tapFeedback } from "@/lib/haptics";
import { landName, nextLandAddition } from "@/lib/land";
import { XP_PER_LEVEL } from "@/lib/leveling";
import { FULL_LAND_LEVEL, levelUp } from "@/lib/mapGuide";
import { colors, motion, palette, radius, spacing, type } from "@/theme";
import type { GameProps } from "./types";

/** A few taps from one flag to the whole garden, on a practice piece of land. */
export function GrowGame({ size, onPlayed }: GameProps) {
  const reducedMotion = useReducedMotion();
  const [level, setLevel] = useState(1);
  const pop = useRef(new Animated.Value(1)).current;
  const full = level >= FULL_LAND_LEVEL;
  const next = nextLandAddition(level);

  useEffect(() => {
    if (level === 1 || reducedMotion) return;
    pop.setValue(0.86);
    Animated.spring(pop, { toValue: 1, ...motion.spring, friction: 5 }).start();
  }, [level, pop, reducedMotion]);

  const add = () => {
    if (full) { tapFeedback(); setLevel(1); return; }
    const to = levelUp(level);
    setLevel(to);
    if (to >= FULL_LAND_LEVEL) {
      successFeedback();
      onPlayed();
    } else tapFeedback();
  };

  return (
    <>
      <View>
        <Animated.View style={{ transform: [{ scale: pop }] }}><Land level={level} size={size} /></Animated.View>
        {level > 1 ? <ConfettiBurst key={level} spread={full ? 230 : 130} /> : null}
      </View>
      <View style={styles.meter} accessible accessibilityLiveRegion="polite">
        <ProgressRing progress={level / FULL_LAND_LEVEL} size={62} stroke={8} track={palette.nightDeep} fill={palette.sun} face={palette.night}>
          <Text style={styles.level}>{level}</Text>
        </ProgressRing>
        <View style={styles.words}>
          <Text style={styles.name}>{landName(level)}</Text>
          <Text style={styles.next}>{next ? `Next: ${next}` : "Every piece is in place"}</Text>
        </View>
      </View>
      <View style={styles.action}><Button label={full ? "Grow it again" : `Add ${XP_PER_LEVEL} XP`} icon={full ? "refresh" : "flash"} variant="secondary" onPress={add} /></View>
    </>
  );
}

const styles = StyleSheet.create({
  meter: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: palette.nightLift },
  level: { ...type.number, fontSize: 24, lineHeight: 28, color: colors.onNight },
  words: { flex: 1 },
  name: { ...type.heading, color: colors.onNight },
  next: { ...type.caption, color: colors.onNightDim },
  action: { alignSelf: "stretch" },
});
