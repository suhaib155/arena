import { StyleSheet, Text, View } from "react-native";
import { colors, radius, shadows, spacing, type } from "@/theme";
import { IconTile } from "./IconTile";
import type { IoniconName } from "@/types";

interface StatCardProps {
  icon: IoniconName;
  value: string | number;
  label: string;
  tint?: string;
}

export function StatCard({ icon, value, label, tint = colors.primary }: StatCardProps) {
  return (
    <View style={styles.card}>
      <IconTile icon={icon} tint={tint} size={44} />
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
    ...shadows.card,
  },
  value: {
    ...type.number,
    fontSize: 26,
  },
  label: { ...type.caption },
});
