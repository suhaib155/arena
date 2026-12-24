import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { radius, spacing, tones, type, type Tone } from "@/theme";
import type { IoniconName } from "@/types";

export type ReadinessTone = "neutral" | "ok" | "ready" | "warning" | "danger";

interface ReadinessChipProps {
  icon: IoniconName;
  label: string;
  tone?: ReadinessTone;
  /** Optional: render as a full-width row rather than an inline pill. */
  block?: boolean;
}

const TONE: Record<ReadinessTone, Tone> = {
  neutral: tones.neutral,
  ok: tones.positive,
  ready: tones.positive,
  warning: tones.caution,
  danger: tones.urgent,
};

/**
 * Compact status chip for GPS / permission / signal readiness. The label text
 * always states the status, so the state is never conveyed by colour alone; the
 * icon pairs the tone with shape. Reused by Start Move and Active Move.
 */
export function ReadinessChip({ icon, label, tone = "neutral", block = false }: ReadinessChipProps) {
  const c = TONE[tone];
  return (
    <View
      style={[styles.chip, { backgroundColor: c.tint }, block && styles.block]}
      accessibilityRole="text"
      accessibilityLabel={`Status: ${label}`}
    >
      <Ionicons name={icon} size={16} color={c.ink} />
      <Text style={[styles.label, { color: c.ink }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
  },
  block: { alignSelf: "stretch" },
  label: { ...type.captionStrong },
});
