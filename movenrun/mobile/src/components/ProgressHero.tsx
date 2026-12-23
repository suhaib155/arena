import { StyleSheet, Text, View } from "react-native";
import { colors, EDGE, palette, radius, spacing, type } from "@/theme";
import { XPBar } from "./XPBar";

interface ProgressHeroProps {
  /** Dominant value, e.g. "2". */
  value: string | number;
  /** Trailing part of the fraction, e.g. "/ 17". Optional. */
  outOf?: string;
  /** Short label under the value, e.g. "objectives complete". */
  label: string;
  /** 0..100. */
  percent: number;
  /** Editorial one-liner under the bar. */
  statement: string;
  /** Bar colour. Defaults to the progress green. */
  accent?: string;
}

/**
 * Dominant progress statement: one large real value + a compact bar + a concise
 * statement. The single hero of Objectives (and reusable for other progression
 * surfaces) — replaces a wall of equal cards with one clear answer to "how far
 * am I?". Progress is conveyed by the value/percent text, not colour alone.
 */
export function ProgressHero({ value, outOf, label, percent, statement, accent = palette.progressGreen }: ProgressHeroProps) {
  const pct = Math.max(0, Math.min(100, percent));
  return (
    <View
      style={styles.card}
      accessibilityRole="summary"
      accessibilityLabel={`${value}${outOf ? ` ${outOf}` : ""} ${label}, ${pct}%. ${statement}`}
    >
      <View style={styles.topRow}>
        <View style={styles.valueWrap}>
          <Text style={styles.value}>{value}</Text>
          {outOf ? <Text style={styles.outOf}> {outOf}</Text> : null}
        </View>
        <View style={styles.pctChip}>
          <Text style={styles.pctText}>{pct}%</Text>
        </View>
      </View>
      <Text style={styles.label}>{label}</Text>
      <XPBar progress={pct / 100} fill={accent} onNight />
      <Text style={styles.statement}>{statement}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: palette.night,
    borderRadius: radius.xl,
    borderBottomWidth: EDGE.float,
    borderColor: palette.nightDeep,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  valueWrap: { flexDirection: "row", alignItems: "baseline", flexShrink: 1 },
  value: { ...type.number, fontSize: 54, lineHeight: 60, letterSpacing: -2, color: colors.onNight },
  outOf: { ...type.number, fontSize: 24, color: colors.onNightDim },
  pctChip: { backgroundColor: palette.progressGreen, borderRadius: radius.pill, paddingVertical: 5, paddingHorizontal: spacing.md },
  pctText: { ...type.heading, fontSize: 16, color: colors.onAction, fontVariant: ["tabular-nums"] },
  label: { ...type.heading, fontSize: 16, color: colors.onNight, marginTop: -4 },
  statement: { ...type.body, fontSize: 14, lineHeight: 20, color: colors.onNightDim },
});
