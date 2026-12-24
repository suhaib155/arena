import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { colors, palette, pressFade, radius, selectionRing, spacing, type } from "@/theme";

/** One answer in a pick-one question. Every option is the same size and weight
 *  until the player chooses, so no answer looks like the expected one. */
export function ChoiceChip({ label, selected, onPress, leading }: {
  label: string;
  selected: boolean;
  onPress(): void;
  leading?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={pressFade([styles.chip, selectionRing(selected, colors.primary), selected ? styles.selected : null])}
    >
      {leading}
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flex: 1,
    minHeight: 58,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
  },
  selected: { backgroundColor: palette.mint },
  label: { ...type.heading, fontSize: 17, textAlign: "center" },
});
