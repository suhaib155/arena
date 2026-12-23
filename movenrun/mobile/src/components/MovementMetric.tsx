import { StyleSheet, Text, View } from "react-native";
import { colors, spacing, type } from "@/theme";

interface MovementMetricProps {
  value: string;
  label: string;
  /** "hero" for the single dominant metric; "tile" for the supporting row. */
  size?: "hero" | "tile";
  tint?: string;
  /** Light text, for the dark live screen. */
  onNight?: boolean;
}

/**
 * A single movement metric (value + label). One dominant `hero` metric plus a
 * row of `tile` metrics gives the Active Move and summary screens clear
 * hierarchy instead of a grid of equal numbers. Tabular figures keep the value
 * from jittering as it counts.
 */
export function MovementMetric({ value, label, size = "tile", tint, onNight = false }: MovementMetricProps) {
  const hero = size === "hero";
  return (
    <View style={hero ? styles.heroWrap : styles.tile} accessibilityLabel={`${label}: ${value}`}>
      {/* One line: a pace like 11'17" must not break across two lines when a
          fourth tile (loop area) narrows the row. It shrinks a little instead. */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={[hero ? styles.heroValue : styles.tileValue, onNight ? { color: colors.onNight } : null, tint ? { color: tint } : null]}
      >
        {value}
      </Text>
      <Text style={[hero ? styles.heroLabel : styles.tileLabel, onNight ? { color: colors.onNightDim } : null]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  /* The distance is the one number read mid-stride, so it is as large as the
     line allows, with its label tucked under it. */
  heroWrap: { alignItems: "center" },
  heroValue: {
    ...type.number,
    fontSize: 76,
    lineHeight: 92,
    letterSpacing: -3,
    includeFontPadding: true,
  },
  heroLabel: { ...type.body, marginTop: -10 },
  tile: { flex: 1, alignItems: "center", paddingHorizontal: spacing.xs },
  tileValue: {
    ...type.number,
    fontSize: 30,
    lineHeight: 37,
    includeFontPadding: true,
  },
  tileLabel: { ...type.caption },
});
