import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { Card } from "@/components/Card";
import { CountUpText } from "@/components/CountUpText";
import { LoopShape } from "@/components/LoopShape";
import { colors, ink, motion, palette, radius, shadows, spacing, tints, type } from "@/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { formatAreaKm2, ringToPath, type FinishedLoop } from "@/lib/loopShape";

const SHAPE_SIZE = 176;

/**
 * The replay of a closed loop on the summary screen.
 *
 * The trail draws itself, the inside fills, then a chip pops and the area
 * counts up. It is the moment a player screenshots, so it works without a
 * basemap: the shape is drawn from the route itself, normalised, with no
 * coordinates on screen.
 *
 * Every number here is a Preview from this phone's GPS. The server check
 * decides what counts, and the copy says so once, plainly.
 */
export function LoopReplayCard({ loop, distanceKm }: { loop: FinishedLoop; distanceKm: number }) {
  const reducedMotion = useReducedMotion();
  const path = useMemo(() => {
    try { return ringToPath(loop.ring, SHAPE_SIZE, 14); } catch { return ""; }
  }, [loop.ring]);
  const [drawn, setDrawn] = useState(false);
  const pop = useRef(new Animated.Value(0)).current;

  const handleDrawn = useCallback(() => setDrawn(true), []);

  useEffect(() => {
    if (!drawn) return;
    Animated.timing(pop, {
      toValue: 1,
      duration: reducedMotion ? 150 : motion.duration.quick + 100,
      easing: reducedMotion
        ? Easing.linear
        : Easing.bezier(motion.easing.back[0], motion.easing.back[1], motion.easing.back[2], motion.easing.back[3]),
      useNativeDriver: true,
    }).start();
  }, [drawn, pop, reducedMotion]);

  const loopsLabel = loop.loops === 1 ? "Loop closed" : `${loop.loops} loops closed`;
  const areaKm2 = loop.loops === 1 ? loop.areaKm2 : loop.totalAreaKm2;
  /* Below 0.01 km² a count-up would spin through zeros; show the words. */
  const countable = areaKm2 >= 0.01;
  /* A path that could not be built drops the card, never the screen. */
  if (path === "") return null;

  return (
    <Card variant="hero" style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.kicker}>Loop replay</Text>
        <View style={styles.preview}>
          <Text style={styles.previewText}>Preview</Text>
        </View>
      </View>

      <View
        style={styles.stage}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${loopsLabel}. Shape of your loop, about ${formatAreaKm2(areaKm2)} inside. Preview.`}
      >
        <LoopShape path={path} size={SHAPE_SIZE} closed onDrawn={handleDrawn} strokeWidth={5} delay={600} />
        <Animated.View
          style={[
            styles.chip,
            {
              opacity: pop,
              transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
            },
          ]}
        >
          <Ionicons name="checkmark-circle" size={16} color={palette.pulseGreen} />
          <Text style={styles.chipText}>{loopsLabel}</Text>
        </Animated.View>
      </View>

      <View style={styles.stats}>
        <View style={styles.stat} accessible accessibilityLabel={`${distanceKm.toFixed(2)} kilometres moved`}>
          {drawn ? (
            <CountUpText value={distanceKm} decimals={2} duration={motion.duration.count} style={styles.statValue} />
          ) : (
            <Text style={styles.statValue}>0.00</Text>
          )}
          <Text style={styles.statUnit}>km moved</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.stat} accessible accessibilityLabel={`${formatAreaKm2(areaKm2)} inside the loop`}>
          {drawn && countable ? (
            <CountUpText value={areaKm2} decimals={2} duration={motion.duration.count} style={styles.statValue} />
          ) : (
            <Text style={styles.statValue}>{countable ? "0.00" : "< 0.01"}</Text>
          )}
          <Text style={styles.statUnit}>km² inside</Text>
        </View>
      </View>

      <Text style={styles.note}>
        Measured on this phone. The server check decides what counts.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  kicker: { ...type.label, color: ink.green },
  preview: {
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  previewText: { ...type.label, fontSize: 10, color: colors.textDim },
  stage: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: spacing.sm,
    /* Room under the shape for the chip, so it never covers the loop. */
    paddingBottom: spacing.xxxl,
    backgroundColor: tints.greenWash,
    borderRadius: radius.xl,
  },
  chip: {
    position: "absolute",
    bottom: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs + 2,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    ...shadows.card,
  },
  chipText: { ...type.body, fontFamily: "PlusJakartaSans_700Bold", fontSize: 13, color: colors.text },
  stats: { flexDirection: "row", alignItems: "stretch" },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statValue: { ...type.stat },
  statUnit: { ...type.caption, color: colors.textDim },
  divider: { width: 1, backgroundColor: colors.border, marginHorizontal: spacing.md },
  note: { ...type.caption, textAlign: "center" },
});
