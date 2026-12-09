import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { colors, motion, palette, type } from "@/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * A ring that fills to a value, with the number in the middle and a caption
 * under it. The ring sweeps in once on mount.
 */
export function RingMeter({
  value,
  progress,
  caption,
  color = palette.pulseGreen,
  size = 76,
  stroke = 7,
}: {
  /** What the centre says, e.g. "359" or "2/5". */
  value: string;
  /** 0 to 1. */
  progress: number;
  caption?: string;
  color?: string;
  size?: number;
  stroke?: number;
}) {
  const reducedMotion = useReducedMotion();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducedMotion) { sweep.setValue(p); return; }
    const a = Animated.timing(sweep, {
      toValue: p,
      duration: motion.duration.count,
      easing: Easing.bezier(motion.easing.outExpo[0], motion.easing.outExpo[1], motion.easing.outExpo[2], motion.easing.outExpo[3]),
      useNativeDriver: false,
    });
    a.start();
    return () => a.stop();
  }, [p, reducedMotion, sweep]);

  const offset = sweep.interpolate({ inputRange: [0, 1], outputRange: [c, 0] });

  return (
    <View style={styles.wrap} accessible accessibilityLabel={`${value}${caption ? ` ${caption}` : ""}`}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} style={{ transform: [{ rotate: "-90deg" }] }}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={palette.dustGray} strokeOpacity={0.45} strokeWidth={stroke} fill="none" />
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={offset}
          />
        </Svg>
        <View style={styles.center}>
          <Text style={[styles.value, { fontSize: size * 0.26 }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
        </View>
      </View>
      {caption ? <Text style={styles.caption} numberOfLines={1}>{caption}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: 6 },
  center: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  value: { ...type.stat, lineHeight: undefined, color: colors.text },
  caption: { ...type.caption, fontSize: 12, color: colors.textDim },
});
