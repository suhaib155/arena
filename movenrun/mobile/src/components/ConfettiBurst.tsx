import { memo, useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { palette } from "@/theme";

const PIECES = 22;
const COLORS = [palette.sun, palette.progressGreen, palette.voltMint, palette.heatCoral, palette.ivory];

/**
 * One burst of paper from the middle of its box, up and out, then down. Shown
 * only behind something that really happened. Nothing with Reduce Motion on.
 */
export const ConfettiBurst = memo(function ConfettiBurst({ delay = 0, spread = 170 }: { delay?: number; spread?: number }) {
  const reducedMotion = useReducedMotion();
  const t = useRef(new Animated.Value(0)).current;
  const pieces = useMemo(() => Array.from({ length: PIECES }, (_, i) => {
    // A fixed scatter, so the burst looks thrown rather than ruled.
    const angle = (i / PIECES) * Math.PI * 2 + (i % 3) * 0.21;
    const reach = spread * (0.55 + ((i * 7) % 10) / 20);
    return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach * 0.75, color: COLORS[i % COLORS.length], turn: `${(i % 2 ? 1 : -1) * (220 + i * 23)}deg`, wide: i % 3 === 0 };
  }), [spread]);

  useEffect(() => {
    if (reducedMotion) return;
    t.setValue(0);
    const run = Animated.timing(t, { toValue: 1, delay, duration: 1500, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [delay, reducedMotion, t]);

  if (reducedMotion) return null;
  return (
    <View style={styles.root} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      {pieces.map((p, i) => (
        <Animated.View
          key={i}
          style={[styles.piece, p.wide ? styles.wide : null, {
            backgroundColor: p.color,
            opacity: t.interpolate({ inputRange: [0, 0.04, 0.7, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, p.x] }) },
              { translateY: t.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, p.y - 34, p.y + 46] }) },
              { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ["0deg", p.turn] }) },
            ],
          }]}
        />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  piece: { position: "absolute", width: 8, height: 14, borderRadius: 3 },
  wide: { width: 13, height: 9 },
});
