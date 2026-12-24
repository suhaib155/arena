import { StyleSheet, Text, View } from "react-native";
import { spacing, type } from "@/theme";

interface SectionHeaderProps {
  title: string;
  /** Optional trailing text, e.g. a count or "See all". */
  trailing?: string;
}

/** Consistent section heading so vertical rhythm matches across screens. */
export function SectionHeader({ title, trailing }: SectionHeaderProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      {trailing ? <Text style={styles.trailing}>{trailing}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.md },
  title: { ...type.title, fontSize: 22, lineHeight: 28, flexShrink: 1 },
  trailing: { ...type.captionStrong, fontVariant: ["tabular-nums"] },
});
