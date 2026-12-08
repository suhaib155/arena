import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, ink, radius, spacing } from "@/theme";
import type { IoniconName } from "@/types";

export type StatusTone = "primary" | "success" | "neutral" | "warning";

interface StatusPillProps {
  icon: IoniconName;
  label: string;
  tone?: StatusTone;
}

const TONE: Record<StatusTone, string> = {
  primary: ink.blue,
  success: ink.green,
  neutral: ink.neutral,
  warning: ink.gold,
};

/**
 * A small white status pill, as in the reels: coloured icon, dark label. The
 * label always states the status and the icon reinforces it, so status is
 * never conveyed by colour alone. Reads clearly to a screen reader.
 */
export function StatusPill({ icon, label, tone = "neutral" }: StatusPillProps) {
  const c = TONE[tone];
  return (
    <View style={styles.pill} accessibilityRole="text" accessibilityLabel={label}>
      <Ionicons name={icon} size={13} color={c} />
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  label: { fontFamily: "PlusJakartaSans_600SemiBold", fontSize: 12, fontWeight: "600", color: colors.text },
});
