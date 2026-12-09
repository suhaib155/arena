import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import { colors, palette } from "@/theme";

/**
 * The MovenRun mark: an outlined location pin and the Sora wordmark.
 * The only logo inside the app; the launcher icon stays outside it.
 */
export function PinMark({ size = 28, color = palette.pulseGreen }: { size?: number; color?: string }) {
  return (
    <Svg width={size * (40 / 44)} height={size} viewBox="0 0 40 44">
      <Path
        d="M20 41.5C20 41.5 5 27.6 5 16.5A15 15 0 0 1 35 16.5C35 27.6 20 41.5 20 41.5Z"
        stroke={color}
        strokeWidth={3.5}
        strokeLinejoin="round"
        fill="none"
      />
      <Circle cx={20} cy={16.5} r={5.5} stroke={color} strokeWidth={3.5} fill="none" />
    </Svg>
  );
}

export function Logo({ size = 28, color = colors.text, mark = palette.pulseGreen }: { size?: number; color?: string; mark?: string }) {
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel="MovenRun">
      <PinMark size={size} color={mark} />
      <Text style={[styles.word, { fontSize: size * 0.82, lineHeight: size, color }]}>MovenRun</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  word: { fontFamily: "Sora_700Bold", fontWeight: "700", letterSpacing: -0.5 },
});
