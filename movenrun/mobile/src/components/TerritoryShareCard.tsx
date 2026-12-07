import { StyleSheet, Text, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";

import { colors, ink, mapColors, palette, playerColors, radius, shadows, spacing, type } from "@/theme";
import { STREET_SCENES, type StreetSceneId } from "@/lib/streetScenes";
import { Emblem } from "./Emblem";

interface TerritoryShareCardProps {
  questTitle: string;
  xpGained: number;
  level: number;
  streak: number;
  /** Which real street scene the loop is drawn on. */
  scene?: StreetSceneId;
}

/**
 * The share card for a finished territory loop: the loop on real roads, the
 * area and distance, and the game numbers (XP, level, streak). Shown as a
 * preview until the server confirms the loop.
 */
export function TerritoryShareCard({ questTitle, xpGained, level, streak, scene = "okhlaVihar" }: TerritoryShareCardProps) {
  const s = STREET_SCENES[scene];
  const loop = s.loops[0];
  const fill = playerColors.you.color;
  return (
    <View style={styles.card} accessible accessibilityLabel={`${questTitle}. ${loop.km2} square kilometres, ${xpGained} XP, level ${level}, ${streak} day streak.`}>
      <View style={styles.brandRow}>
        <Emblem size={14} color={palette.pulseGreen} />
        <Text style={styles.brand}>MovenRun</Text>
        <View style={styles.spacer} />
        <View style={styles.chip}><Text style={styles.chipText}>Preview</Text></View>
      </View>

      <View style={styles.stage}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
          <Rect x={0} y={0} width={100} height={100} fill={mapColors.land} />
          <Path d={s.roads} stroke={mapColors.road} strokeWidth={0.5} fill="none" strokeLinecap="round" />
          <Path d={loop.d} fill={fill} fillOpacity={playerColors.you.fillAlpha} stroke={fill} strokeWidth={1.4} strokeLinejoin="round" />
        </Svg>
        <View style={styles.areaTag}>
          <Text style={styles.areaText}>{loop.place} · {loop.km2.toFixed(2)} km²</Text>
        </View>
      </View>

      <Text style={styles.label}>Loop closed</Text>
      <Text style={styles.quest} numberOfLines={1}>{questTitle}</Text>

      <View style={styles.statsRow}>
        <Stat value={`+${xpGained}`} label="XP" color={ink.gold} />
        <Stat value={`${(loop.metres / 1000).toFixed(1)} km`} label="Distance" color={ink.blue} />
        <Stat value={`L${level}`} label="Level" color={ink.violet} />
        <Stat value={`${streak}`} label="Streak" color={palette.heatCoral} />
      </View>

      <Text style={styles.credit}>Map © OpenStreetMap contributors</Text>
    </View>
  );
}

function Stat({ value, label, color }: { value: string; label: string; color: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: "stretch",
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.float,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  brand: { ...type.heading, fontSize: 14, letterSpacing: 0.2 },
  spacer: { flex: 1 },
  chip: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: palette.pulseGreen },
  chipText: { ...type.label, fontSize: 9, color: colors.surface },
  stage: { width: "100%", aspectRatio: 1, borderRadius: radius.lg, overflow: "hidden", backgroundColor: mapColors.land },
  areaTag: {
    position: "absolute",
    left: spacing.sm,
    bottom: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  areaText: { ...type.label, fontSize: 10, color: ink.blue },
  label: { ...type.label, color: ink.green },
  quest: { ...type.heading, fontSize: 18 },
  statsRow: { flexDirection: "row", justifyContent: "space-between", paddingTop: spacing.xs },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statValue: { ...type.stat, fontSize: 15 },
  statLabel: { ...type.caption, fontSize: 10, color: colors.textDim },
  credit: { ...type.caption, fontSize: 9, color: colors.textFaint, textAlign: "right" },
});
