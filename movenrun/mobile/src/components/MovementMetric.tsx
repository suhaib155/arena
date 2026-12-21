import { StyleSheet, Text, View } from "react-native";
import { colors, fonts, spacing, type } from "@/theme";

interface MovementMetricProps {
  value: string;
  label: string;
  /** "hero" for the single dominant metric; "tile" for the supporting row. */
  size?: "hero" | "tile";
  tint?: string;
}

/**
 * A single movement metric (value + label). One dominant `hero` metric plus a
 * row of `tile` metrics gives the Active Move and summary screens clear
 * hierarchy instead of a grid of equal numbers. Tabular figures keep the value
 * from jittering as it counts.
 */
export function MovementMetric({ value, label, size = "tile", tint }: MovementMetricProps) {
  const hero = size === "hero";
  return (
    <View style={hero ? styles.heroWrap : styles.tile} accessibilityLabel={`${label}: ${value}`}>
      <Text style={hero ? styles.heroLabel : styles.tileLabel}>{label}</Text>
      {/* One line: a pace like 11'17" must not break across two lines when a
          fourth tile (loop area) narrows the row. It shrinks a little instead. */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={[hero ? styles.heroValue : styles.tileValue, tint ? { color: tint } : null]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  /* Live numerals in Sora, left-aligned under a quiet label, as on the
     Routes live screen: the distance is the one number read mid-stride. */
  heroWrap: { alignItems: "flex-start", gap: 0, paddingVertical: spacing.xs },
  heroValue: {
    ...type.display,
    fontFamily: fonts.heading,
    fontSize: 58,
    lineHeight: 72,
    includeFontPadding: true,
    letterSpacing: -1.5,
    fontVariant: ["tabular-nums"],
  },
  heroLabel: { ...type.kicker, color: colors.textDim },
  tile: { flex: 1, alignItems: "flex-start", gap: 2, paddingVertical: spacing.xs, paddingHorizontal: spacing.xs },
  tileValue: {
    ...type.title,
    fontFamily: fonts.heading,
    fontSize: 22,
    lineHeight: 30,
    includeFontPadding: true,
    fontVariant: ["tabular-nums"],
  },
  tileLabel: { ...type.caption, fontSize: 12, color: colors.textDim },
});
