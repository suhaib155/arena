import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ScalePress } from "./ScalePress";
import { GameBadge } from "./GameBadge";
import { colors, glow, ink, palette, radius, spacing, type } from "@/theme";
import type { Task } from "@/lib/tasks";

/** Task identity and qualification remain owned by the existing board. */
export function MissionCard({ task, progressLabel, onPress }: { task: Task; progressLabel: string; onPress(): void }) {
  return <ScalePress onPress={onPress} accessibilityRole="button" accessibilityLabel={`${task.title}. ${task.detail}. ${task.cta}`} style={styles.root}>
    <View style={styles.blob} pointerEvents="none" />
    <View style={styles.top}><Text style={styles.kicker}>Today's mission</Text><Text style={styles.progress}>{progressLabel}</Text></View>
    <View style={styles.row}>
      <GameBadge icon={task.icon} tone={task.tone === "gold" ? "gold" : task.tone === "green" ? "green" : "blue"} size={42} />
      <View style={styles.words}><Text style={styles.title}>{task.title}</Text><Text style={styles.detail}>{task.detail}</Text></View>
      <Ionicons name="arrow-forward" size={21} color={colors.surface} />
    </View>
    {task.reward > 0 ? <Text style={styles.reward}>{task.reward} XP objective</Text> : null}
  </ScalePress>;
}
const styles = StyleSheet.create({
  root: { backgroundColor: ink.blue, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.sm, overflow: "hidden", ...glow(ink.blue) },
  blob: { position: "absolute", right: -40, top: -50, width: 160, height: 160, borderRadius: 80, backgroundColor: palette.deedViolet, opacity: 0.45 },
  top: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: spacing.xs },
  kicker: { ...type.label, fontSize: 10, color: palette.voltMint }, progress: { ...type.caption, fontSize: 11, color: colors.surface },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md }, words: { flex: 1, gap: spacing.xs },
  title: { ...type.heading, fontSize: 20, lineHeight: 26, color: colors.surface },
  detail: { ...type.caption, fontSize: 13, lineHeight: 18, color: colors.surface, opacity: 0.86 }, reward: { ...type.label, color: palette.moveGold, textAlign: "right" },
});
