import { StyleSheet, Text, View } from "react-native";
import { ScalePress } from "./ScalePress";
import { Art } from "./Art";
import { artForIcon } from "@/lib/art";
import { colors, EDGE, fonts, palette, radius, spacing, type } from "@/theme";
import type { Task } from "@/lib/tasks";

/**
 * Today's quest: the dark slab under the hero, with the task's own object
 * standing out of its corner.
 *
 * Task identity and qualification remain owned by the existing board. The
 * card shows the objective's reward as pending; it never claims XP was earned.
 */
export function MissionCard({ task, progressLabel, onPress }: { task: Task; progressLabel: string; onPress(): void }) {
  return <ScalePress to={0.98} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${task.title}. ${task.detail}. ${task.cta}`} style={styles.root}>
    <View style={styles.words}>
      <Text style={styles.kicker}>Today's quest</Text>
      <Text style={styles.title}>{task.title}</Text>
      <Text style={styles.detail}>{task.detail}</Text>
      <View style={styles.footer}>
        <View style={styles.pill}><Text style={styles.progress}>{progressLabel}</Text></View>
        {task.reward > 0 ? <View style={[styles.pill, styles.rewardPill]}><Text style={styles.reward}>{task.reward} XP to earn</Text></View> : null}
      </View>
    </View>
    <Art name={artForIcon(task.icon) ?? "flag"} size={128} style={styles.art} />
  </ScalePress>;
}
const styles = StyleSheet.create({
  root: {
    flexDirection: "row",
    backgroundColor: palette.night,
    borderRadius: radius.xl,
    borderBottomWidth: EDGE.float,
    borderColor: palette.nightDeep,
    padding: spacing.lg,
    paddingRight: spacing.sm,
    minHeight: 152,
  },
  words: { flex: 1, gap: 3, zIndex: 1 },
  kicker: { ...type.kicker, color: palette.progressGreen },
  title: { ...type.display, fontSize: 28, lineHeight: 31, color: colors.onNight },
  detail: { ...type.body, fontSize: 14, lineHeight: 19, color: colors.onNightDim, paddingRight: spacing.xs },
  footer: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, marginTop: spacing.sm },
  pill: { backgroundColor: palette.nightLift, borderRadius: radius.pill, paddingVertical: 5, paddingHorizontal: spacing.md },
  progress: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: colors.onNight },
  rewardPill: { backgroundColor: palette.sun },
  reward: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: colors.onAction },
  art: { alignSelf: "center", marginLeft: -8, marginVertical: -8 },
});
