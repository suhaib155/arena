import { StyleSheet, Text, View } from "react-native";
import { ProgressRing } from "./ProgressRing";
import { colors, palette, type } from "@/theme";

/** The level, inside a ring that fills with progress to the next one. */
export function LevelRing({ level, progress, size = 48, track = colors.surfaceAlt, fill = palette.sun, ink = colors.text, face = colors.surface }: {
  level: number;
  /** 0..1 towards the next level. */
  progress: number;
  size?: number;
  track?: string;
  fill?: string;
  ink?: string;
  face?: string;
}) {
  const percent = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  return (
    <View accessible accessibilityLabel={`Level ${level}, ${percent} percent to level ${level + 1}`}>
      <ProgressRing progress={progress} size={size} stroke={Math.max(4, Math.round(size * 0.115))} track={track} fill={fill} face={face}>
        <Text style={[styles.level, { fontSize: size * 0.42, lineHeight: size * 0.52, color: ink }]} allowFontScaling={false}>{level}</Text>
      </ProgressRing>
    </View>
  );
}

const styles = StyleSheet.create({
  level: { ...type.number, letterSpacing: -0.5, textAlign: "center" },
});
