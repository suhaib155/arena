import { memo, useEffect, useRef } from "react";
import { Animated, Easing, Image, type ImageSourcePropType, type StyleProp, type ViewStyle } from "react-native";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { landName, landStage, type LandStage } from "@/lib/land";

const SOURCES: Readonly<Record<LandStage, ImageSourcePropType>> = {
  1: require("../../assets/art/land/land-1.webp"),
  2: require("../../assets/art/land/land-2.webp"),
  3: require("../../assets/art/land/land-3.webp"),
  4: require("../../assets/art/land/land-4.webp"),
  5: require("../../assets/art/land/land-5.webp"),
  6: require("../../assets/art/land/land-6.webp"),
};

const FLOAT_MS = 2600;
const FLOAT_PT = 7;

/**
 * The player's land at their current level (see `lib/land.ts`). It drifts up
 * and down very slightly; with Reduce Motion on it stays still.
 */
export const Land = memo(function Land({ level, size, still = false, style }: {
  level: number;
  size: number;
  /** No drift, for small or repeated uses. */
  still?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const reducedMotion = useReducedMotion();
  const rise = useRef(new Animated.Value(0)).current;
  const animate = !still && !reducedMotion;

  useEffect(() => {
    if (!animate) {
      rise.setValue(0);
      return;
    }
    const step = (toValue: number) =>
      Animated.timing(rise, { toValue, duration: FLOAT_MS, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [animate, rise]);

  return (
    <Animated.View
      style={[
        { width: size, height: size, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [0, -FLOAT_PT] }) }] },
        style,
      ]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Your land at level ${level}: ${landName(level)}`}
    >
      <Image source={SOURCES[landStage(level)]} style={{ width: size, height: size }} resizeMode="contain" fadeDuration={0} />
    </Animated.View>
  );
});
