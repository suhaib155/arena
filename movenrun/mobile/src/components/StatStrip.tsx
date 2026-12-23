import { StyleSheet, Text, View } from "react-native";
import { colors, palette, radius, shadows, spacing, type } from "@/theme";

export interface StripStat {
  value: string;
  label: string;
  tint?: string;
}

/** Two to four figures side by side: the number first, its name under it. */
export function StatStrip({ stats, onNight = false }: { stats: readonly StripStat[]; onNight?: boolean }) {
  return (
    <View style={[styles.strip, onNight ? styles.night : styles.slab]}>
      {stats.map((stat, i) => (
        <View
          key={stat.label}
          accessible
          accessibilityLabel={`${stat.label}: ${stat.value}`}
          style={[styles.stat, i > 0 ? [styles.divided, onNight ? styles.dividedNight : null] : null]}
        >
          <Text
            style={[styles.value, onNight ? { color: colors.onNight } : null, stat.tint ? { color: stat.tint } : null]}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.4}
          >
            {stat.value}
          </Text>
          <Text style={[styles.label, onNight ? { color: colors.onNightDim } : null]} maxFontSizeMultiplier={1.4}>
            {stat.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", borderRadius: radius.lg, paddingVertical: spacing.md },
  slab: { backgroundColor: colors.surface, ...shadows.card },
  night: { backgroundColor: palette.nightDeep },
  stat: { flex: 1, alignItems: "center", paddingHorizontal: spacing.xs },
  divided: { borderLeftWidth: 1.5, borderLeftColor: colors.border },
  dividedNight: { borderLeftColor: palette.nightLift },
  value: { ...type.number, fontSize: 24, lineHeight: 30 },
  label: { ...type.caption, textAlign: "center" },
});
