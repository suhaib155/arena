import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Art } from "./Art";
import { artForIcon } from "@/lib/art";
import { avatar, colors, fonts, ink, palette, radius, shadows, spacing, tints, type } from "@/theme";
import type { Task } from "@/lib/tasks";
import { ScalePress } from "./ScalePress";

interface TaskRowProps {
  task: Task;
  onPress: () => void;
  /** Where the row sits on the path, so the trail starts and ends cleanly. */
  first?: boolean;
  last?: boolean;
}

/**
 * One stop on today's path.
 *
 * A trail runs down the left through every stop, solid once a stop is done, so
 * the column shows how much is left without reading a word. The picture on the
 * stop is the task's own; done stops swap it for a tick on green.
 */
export function TaskRow({ task, onPress, first = false, last = false }: TaskRowProps) {
  const done = task.state === "done";
  const art = artForIcon(task.icon);

  return (
    <ScalePress
      to={0.985}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${task.title}. ${done ? "Done." : task.detail}`}
      accessibilityHint={done ? undefined : "Opens this task"}
      style={styles.row}
    >
      <View style={styles.rail}>
        <View style={[styles.trail, first ? styles.trailFirst : null, last ? styles.trailLast : null, done ? styles.trailDone : null]} />
        <View style={[styles.stop, done ? styles.stopDone : null]}>
          {done
            ? <Ionicons name="checkmark" size={28} color={colors.onAction} />
            : art ? <Art name={art} size={44} /> : <Ionicons name={task.icon} size={24} color={palette.forest} />}
        </View>
      </View>

      <View style={styles.body}>
        <Text style={[styles.title, done ? styles.titleDone : null]}>{task.title}</Text>
        <Text style={styles.detail} numberOfLines={2}>{task.detail}</Text>
      </View>

      {task.reward > 0 && !done ? (
        <View style={styles.reward}><Text style={styles.rewardText}>+{task.reward} XP</Text></View>
      ) : (
        <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
      )}
    </ScalePress>
  );
}

const STOP = 58;

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 82 },
  rail: { width: STOP, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
  trail: { position: "absolute", top: 0, bottom: 0, width: 8, backgroundColor: colors.edge },
  trailFirst: { top: "50%" },
  trailLast: { bottom: "50%" },
  trailDone: { backgroundColor: palette.progressGreen },
  stop: { ...avatar(STOP), backgroundColor: colors.surface, ...shadows.card },
  stopDone: { backgroundColor: palette.progressGreen, borderColor: colors.actionEdge },
  body: { flex: 1, gap: 1 },
  title: { ...type.heading, fontSize: 17 },
  titleDone: { color: colors.textDim },
  detail: { ...type.caption },
  reward: { backgroundColor: tints.gold, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  rewardText: { fontFamily: fonts.bold, fontSize: 13, color: ink.gold },
});
