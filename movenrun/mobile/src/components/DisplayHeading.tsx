import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, spacing, type } from "@/theme";
/** The one large line a screen opens with. */
export function DisplayHeading({ eyebrow, title, detail, trailing, onNight = false, centered = false }: { eyebrow?: string; title: string; detail?: string; trailing?: ReactNode; onNight?: boolean; centered?: boolean }) {
  return <View style={styles.row}><View style={[styles.words, centered ? styles.centered : null]}>
    {eyebrow ? <Text style={[styles.eyebrow, centered ? styles.centeredText : null, onNight ? { color: colors.onNightDim } : null]}>{eyebrow}</Text> : null}
    <Text accessibilityRole="header" style={[styles.title, centered ? styles.centeredText : null, onNight ? { color: colors.onNight } : null]}>{title}</Text>
    {detail ? <Text style={[styles.detail, centered ? styles.centeredText : null, onNight ? { color: colors.onNightDim } : null]}>{detail}</Text> : null}
  </View>{trailing}</View>;
}
const styles = StyleSheet.create({ row: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.md }, words: { flex: 1, minWidth: 170, gap: spacing.xs }, centered: { alignItems: "center" }, centeredText: { textAlign: "center" }, eyebrow: { ...type.kicker }, title: { ...type.display, fontSize: 32, lineHeight: 36 }, detail: { ...type.body } });
