import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { colors, ink, radius, shadows, spacing, type } from "@/theme";
import type { WarStats } from "@/lib/territoryBoard";
import { pressFade } from "@/lib/shape";

interface WarBarProps {
  war: WarStats;
  onPress?: () => void;
}

const km2 = (v: number) => v.toFixed(2);

/** Your side of the war in one line: ground held, rank, this week's swing. */
function WarBarView({ war, onPress }: WarBarProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`You hold ${km2(war.heldKm2)} square kilometres, rank ${war.rank} in ${war.city}. Open war stats`}
      style={pressFade(styles.bar)}
    >
      <View style={styles.block}>
        <Text style={styles.kicker}>Held</Text>
        <Text style={styles.value}>{km2(war.heldKm2)}<Text style={styles.unit}> km²</Text></Text>
      </View>
      <View style={styles.rule} />
      <View style={styles.block}>
        <Text style={styles.kicker}>{war.city}</Text>
        <Text style={styles.value}>#{war.rank}</Text>
      </View>
      <View style={styles.rule} />
      <View style={styles.block}>
        <Text style={styles.kicker}>This week</Text>
        <Text style={styles.swing}>
          <Text style={styles.gain}>+{km2(war.gainedKm2)}</Text>
          <Text style={styles.sep}>  </Text>
          <Text style={styles.loss}>−{km2(war.lostKm2)}</Text>
        </Text>
      </View>
      <Ionicons name="chevron-up" size={16} color={colors.textFaint} />
    </Pressable>
  );
}

export const WarBar = memo(WarBarView);

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    ...shadows.float,
  },
  block: { flex: 1, gap: 2 },
  rule: { width: StyleSheet.hairlineWidth, alignSelf: "stretch", backgroundColor: colors.border },
  kicker: { ...type.kicker, fontSize: 10 },
  value: { ...type.heading, fontSize: 18, lineHeight: 24, fontVariant: ["tabular-nums"] },
  unit: { ...type.caption, color: colors.textDim },
  swing: { ...type.heading, fontSize: 14, lineHeight: 24, fontVariant: ["tabular-nums"] },
  gain: { color: colors.primary },
  sep: { color: colors.textFaint },
  loss: { color: ink.coral },
});
