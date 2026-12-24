import { StyleSheet, Text, View } from "react-native";
import { colors, palette, radius, spacing, type } from "@/theme";

interface XPBarProps {
  progress: number; // 0..1
  label?: string;
  /** Fill colour. Green is progress; sun is XP. */
  fill?: string;
  /** On a dark hero the empty track is a well, not a wash. */
  onNight?: boolean;
  height?: number;
}

/** The progress bar: a deep track, a solid fill and one line of light along
 *  the top of it, so it reads as a filled tube rather than a flat stripe. */
export function XPBar({ progress, label, fill = palette.progressGreen, onNight = false, height = 16 }: XPBarProps) {
  const pct = Math.max(0, Math.min(1, progress));
  return (
    <View style={styles.wrap}>
      <View style={[styles.track, { height, backgroundColor: onNight ? palette.nightDeep : colors.surfaceAlt }]}>
        {pct > 0 ? (
          <View style={[styles.fill, { width: `${pct * 100}%`, minWidth: height, backgroundColor: fill }]}>
            <View style={[styles.shine, { top: height * 0.22, height: Math.max(2, height * 0.2) }]} />
          </View>
        ) : null}
      </View>
      {label ? <Text style={[styles.label, onNight ? { color: colors.onNightDim } : null]}>{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  track: { borderRadius: radius.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: radius.pill },
  shine: { position: "absolute", left: 8, right: 8, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.45)" },
  label: { ...type.captionStrong },
});
