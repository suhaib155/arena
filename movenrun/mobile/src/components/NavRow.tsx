import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, shadows, spacing, type } from "@/theme";
import type { IoniconName } from "@/types";
import { IconTile } from "./IconTile";
import { ScalePress } from "./ScalePress";

interface NavRowProps {
  icon: IoniconName;
  title: string;
  subtitle?: string;
  /** Optional trailing count/badge text (e.g. "2/5"). */
  trailing?: string;
  onPress: () => void;
  /** Accent for the leading icon tile. Defaults to forest. */
  tint?: string;
  /** Inside a `RowGroup`, which draws the slab for all its rows. */
  plain?: boolean;
}

/**
 * The canonical tappable list row: leading picture, title, supporting line,
 * trailing chevron. Consolidates the many bespoke "chip rows" the screens used
 * to hand-roll, so link lists share one rhythm, one touch target, and one
 * accessible label.
 */
export function NavRow({ icon, title, subtitle, trailing, onPress, tint = colors.primary, plain = false }: NavRowProps) {
  return (
    <ScalePress
      to={0.98}
      onPress={onPress}
      style={plain ? styles.plain : styles.row}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
    >
      <IconTile icon={icon} tint={tint} />
      <View style={styles.body}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {trailing ? <Text style={styles.trailing}>{trailing}</Text> : null}
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </ScalePress>
  );
}

const ROW = {
  flexDirection: "row",
  alignItems: "center",
  gap: spacing.md,
  paddingVertical: spacing.md,
  paddingHorizontal: spacing.md,
  minHeight: 72,
} as const;

const styles = StyleSheet.create({
  row: { ...ROW, backgroundColor: colors.surface, borderRadius: radius.lg, ...shadows.card },
  plain: ROW,
  body: { flex: 1, gap: 1 },
  title: { ...type.heading, fontSize: 17 },
  trailing: { ...type.captionStrong, fontSize: 14, fontVariant: ["tabular-nums"], color: colors.primary },
  subtitle: { ...type.caption },
});
