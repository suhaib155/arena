import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ScalePress } from "./ScalePress";
import { GameBadge } from "./GameBadge";
import { colors, radius, spacing, type } from "@/theme";
import type { Task } from "@/lib/tasks";

/** Task identity and qualification remain owned by the existing board. */
export function MissionCard({ task, progressLabel, onPress }: { task: Task; progressLabel: string; onPress(): void }) {
  return <ScalePress onPress={onPress} accessibilityRole="button" accessibilityLabel={`${task.title}. ${task.detail}. ${task.cta}`} style={styles.root}>
    <View style={styles.top}><Text style={styles.kicker}>Today's mission</Text><Text style={styles.progress}>{progressLabel}</Text></View>
    <View style={styles.row}>
      <GameBadge icon={task.icon} tone={task.tone === "gold" ? "gold" : task.tone === "green" ? "green" : "blue"} size={40} />
      <View style={styles.words}><Text style={styles.title}>{task.title}</Text><Text style={styles.detail}>{task.detail}</Text></View>
      <Ionicons name="arrow-forward" size={20} color={colors.primary} />
    </View>
    {task.reward > 0 ? <Text style={styles.reward}>{task.reward} XP objective</Text> : null}
  </ScalePress>;
}
const styles = StyleSheet.create({
  root: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: spacing.lg, gap: spacing.md },
  top: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: spacing.xs },
  kicker: { ...type.label, color: colors.primary }, progress: { ...type.caption, fontSize: 12, color: colors.textDim },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md }, words: { flex: 1, gap: 2 },
  title: { ...type.title, fontSize: 22, lineHeight: 28 },
  detail: { ...type.caption, fontSize: 13, lineHeight: 18 }, reward: { ...type.caption, fontSize: 12, color: colors.textDim },
});
