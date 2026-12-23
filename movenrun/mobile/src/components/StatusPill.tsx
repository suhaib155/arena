import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { radius, spacing, tones, fonts, type Tone } from "@/theme";
import type { IoniconName } from "@/types";

export type StatusTone = "primary" | "success" | "neutral" | "warning";

interface StatusPillProps {
  icon: IoniconName;
  label: string;
  tone?: StatusTone;
}

const TONE: Record<StatusTone, Tone> = {
  primary: tones.info,
  success: tones.positive,
  neutral: tones.neutral,
  warning: tones.caution,
};

/**
 * A small labelled status pill (identity, wallet, local-preview). The label
 * text always states the status and the icon reinforces it, so status is never
 * conveyed by colour alone. Reads clearly to a screen reader.
 */
export function StatusPill({ icon, label, tone = "neutral" }: StatusPillProps) {
  const c = TONE[tone];
  return (
    <View style={[styles.pill, { backgroundColor: c.tint }]} accessibilityRole="text" accessibilityLabel={label}>
      <Ionicons name={icon} size={15} color={c.ink} />
      <Text style={[styles.label, { color: c.ink }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    borderRadius: radius.pill,
    paddingVertical: 5,
    paddingHorizontal: spacing.md,
  },
  label: { fontSize: 13, lineHeight: 18, fontFamily: fonts.bold },
});
