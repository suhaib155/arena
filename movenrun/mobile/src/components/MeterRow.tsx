import { StyleSheet, Text, View } from "react-native";
import { gamePaint, type GameTone } from "./GameBadge";
import { colors, radius, shadows, spacing, type } from "@/theme";

/** Two or three real figures in one slab, split by hairlines. */
export function MeterRow({ items }: { items: readonly { label: string; value: string | number; tone?: GameTone }[] }) {
  return <View style={styles.row}>{items.map((item, i) => <View key={item.label} style={[styles.item, i > 0 ? styles.divided : null]} accessible accessibilityLabel={`${item.value} ${item.label}`}>
    <Text style={[styles.value, item.tone ? { color: gamePaint[item.tone].ink } : null]} adjustsFontSizeToFit numberOfLines={1}>{item.value}</Text>
    <Text style={styles.label}>{item.label}</Text>
  </View>)}</View>;
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", backgroundColor: colors.surface, borderRadius: radius.lg, paddingVertical: spacing.md, ...shadows.card },
  item: { flex: 1, minWidth: 76, paddingHorizontal: spacing.md, gap: 1 },
  divided: { borderLeftWidth: 1.5, borderLeftColor: colors.border },
  value: { ...type.number, fontSize: 24, lineHeight: 30 },
  label: { ...type.caption, fontSize: 12.5 },
});
