import type { ReactNode } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { GameBadge } from "./GameBadge";
import { XPBar } from "./XPBar";
import { StreakWeek } from "./StreakWeek";
import type { StreakDay } from "@/lib/streakWeek";
import { getLevelInfo } from "@/lib/leveling";
import { colors, spacing, type } from "@/theme";

export function PlayerHud({ totalXp, name = "Mover", streak, week, trailing, compact = false }: {
  totalXp: number; name?: string; streak?: number;
  /** This week's streak days. Shown under the XP bar when given. */
  week?: readonly StreakDay[];
  trailing?: ReactNode; compact?: boolean;
}) {
  const level = getLevelInfo(totalXp);
  const { fontScale } = useWindowDimensions();
  return <View style={styles.root}>
    <View style={styles.row}>
      <GameBadge icon="navigate" size={compact ? 34 : 40} tone="green" />
      <View style={[styles.identity, { minWidth: Math.min(200, 100 * Math.max(1, fontScale)) }]}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.level}>LEVEL {level.level}{streak !== undefined ? ` · ${streak} DAY STREAK` : ""}</Text>
      </View>
      <Text style={styles.xp}>{totalXp.toLocaleString()} XP</Text>
      {trailing}
    </View>
    {!compact ? <View style={styles.progress}>
      <XPBar progress={level.progress} />
      <Text style={styles.next}>{level.xpForLevel - level.xpIntoLevel} XP to level {level.level + 1}</Text>
      {week ? <StreakWeek days={week} /> : null}
    </View> : null}
  </View>;
}
const styles = StyleSheet.create({
  root: { gap: spacing.sm, paddingVertical: spacing.xs }, row: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm },
  identity: { flex: 1, minWidth: 100, gap: 2 }, name: { ...type.heading },
  level: { ...type.label, fontSize: 10, color: colors.textDim },
  xp: { ...type.stat, fontSize: 15, lineHeight: 20, color: colors.text }, progress: { gap: spacing.xs },
  next: { ...type.caption, fontSize: 10, textAlign: "right", color: colors.textDim },
});
