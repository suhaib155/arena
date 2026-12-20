import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ScalePress } from "./ScalePress";
import { GameBadge } from "./GameBadge";
import { colors, palette, radius, spacing, type } from "@/theme";
import type { Task } from "@/lib/tasks";

/**
 * Today's quest, as the sheet under the Play map: a kicker, the task in the
 * editorial face, one supporting line and the board's own progress.
 *
 * Task identity and qualification remain owned by the existing board. The
 * card shows the objective's reward as pending ("XP objective"); it never
 * claims XP was earned.
 */
export function MissionCard({ task, progressLabel, onPress }: { task: Task; progressLabel: string; onPress(): void }) {
  return <ScalePress onPress={onPress} accessibilityRole="button" accessibilityLabel={`${task.title}. ${task.detail}. ${task.cta}`} style={styles.root}>
    <View style={styles.top}>
      <Ionicons name="flag-outline" size={16} color={palette.forest} />
      <Text style={styles.kicker}>Today's quest</Text>
    </View>
    <View style={styles.row}>
      <View style={styles.words}><Text style={styles.title}>{task.title}</Text><Text style={styles.detail}>{task.detail}</Text></View>
      <GameBadge icon={task.icon} tone="green" size={64} />
    </View>
    <View style={styles.footer}>
      <View style={styles.progressPill}>
        <Ionicons name="checkmark-circle" size={15} color={palette.forest} />
        <Text style={styles.progress}>{progressLabel}</Text>
      </View>
      {task.reward > 0 ? <Text style={styles.reward}>{task.reward} XP objective</Text> : null}
      <Ionicons name="chevron-forward" size={18} color={colors.textDim} style={styles.chevron} />
    </View>
  </ScalePress>;
}
const styles = StyleSheet.create({
  root: { gap: spacing.sm, paddingVertical: spacing.xs },
  top: { flexDirection: "row", alignItems: "center", gap: 6 },
  kicker: { ...type.captionStrong, fontSize: 14, color: palette.forest },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  words: { flex: 1, gap: spacing.xs },
  title: { ...type.display, fontSize: 30, lineHeight: 36 },
  detail: { ...type.body, color: colors.textDim },
  footer: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm, minHeight: 32 },
  progressPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.primaryDim,
    borderRadius: radius.pill,
    paddingVertical: 5,
    paddingHorizontal: spacing.sm,
  },
  progress: { ...type.captionStrong, color: palette.forest },
  reward: { ...type.captionStrong, color: colors.textDim },
  chevron: { marginLeft: "auto" },
});
