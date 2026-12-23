import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, palette, radius, spacing, type } from "@/theme";
import { ScalePress } from "./ScalePress";

interface MovementControlBarProps {
  paused: boolean;
  /**
   * True while the session is still starting — the tracker has been asked to
   * run and has not confirmed yet.
   *
   * The controls are inert rather than hidden: the bar keeps its size and
   * position, so nothing shifts under a thumb already reaching for it.
   * `ScalePress` turns this into `accessibilityState.disabled` itself, so the
   * state is announced rather than only dimmed.
   */
  disabled?: boolean;
  onPauseResume: () => void;
  /** Called on an intentional finish. The caller is expected to confirm first
   *  (e.g. a dialog) so a finish is never accidental. */
  onFinish: () => void;
}

/**
 * Bottom control bar for an active session: a large Pause/Resume control and a
 * distinct, separated Finish control. Both are ≥56 px tall with clear labels
 * and accessibility roles. Finish is visually and spatially separated from
 * Pause so it can't be hit by accident, and the active vs paused state is
 * unmistakable from the Pause/Resume button's icon + label + colour (not colour
 * alone).
 */
export function MovementControlBar({
  paused,
  disabled = false,
  onPauseResume,
  onFinish,
}: MovementControlBarProps) {
  return (
    <View style={styles.bar}>
      <ScalePress
        to={0.96}
        onPress={onPauseResume}
        disabled={disabled}
        edge={paused ? { color: colors.actionEdge, depth: 6 } : { color: palette.nightDeep, depth: 6 }}
        style={[styles.control, paused ? styles.resume : styles.pause, disabled && styles.inert]}
        accessibilityRole="button"
        accessibilityLabel={paused ? "Resume session" : "Pause session"}
      >
        <Ionicons
          name={paused ? "play" : "pause"}
          size={26}
          color={paused ? colors.onAction : colors.onNight}
        />
        <Text style={[styles.controlLabel, { color: paused ? colors.onAction : colors.onNight }]}>
          {paused ? "Resume" : "Pause"}
        </Text>
      </ScalePress>

      <ScalePress
        to={0.96}
        onPress={onFinish}
        disabled={disabled}
        edge={{ color: colors.edge, depth: 6 }}
        style={[styles.control, styles.finish, disabled && styles.inert]}
        accessibilityRole="button"
        accessibilityLabel="Finish session"
        accessibilityHint="Ends and reviews this movement session"
      >
        <Ionicons name="flag" size={22} color={colors.text} />
        <Text style={[styles.controlLabel, styles.finishLabel]}>Finish</Text>
      </ScalePress>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", gap: spacing.md, flexShrink: 0 },
  control: {
    flex: 1,
    minHeight: 70,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    minWidth: 44,
  },
  /* On the dark live screen Pause is a raised step of the ground, Resume is
     the action green so a paused session says what to press, and Finish is
     the pale, separate one. */
  pause: { backgroundColor: palette.nightLift },
  resume: { backgroundColor: colors.action },
  /* Dimmed, not removed. The control keeps its box so the layout cannot shift
     between "starting" and "moving" while a thumb is on the way to it. */
  inert: { opacity: 0.5 },
  finish: { backgroundColor: colors.surface },
  controlLabel: { ...type.heading, fontSize: 20, lineHeight: 26, flexShrink: 1, textAlign: "center" },
  finishLabel: { color: colors.text },
});
