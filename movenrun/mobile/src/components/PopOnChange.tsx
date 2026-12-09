import { useEffect, useRef, type ReactNode } from "react";
import { Animated, Easing, type StyleProp, type ViewStyle } from "react-native";

import { motion } from "@/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const back = motion.easing.back;

/**
 * A small "pop" when something meaningful changes: a loop closing, a chip
 * changing state. Scale 1 → 1.08 → 1 with the app's soft overshoot, on the
 * native driver. Nothing happens on first render, and nothing at all with
 * Reduce Motion on: the words in the child already carry the change.
 */
export function PopOnChange({
  trigger,
  children,
  style,
}: {
  /** Any value; the pop plays each time it changes after mount. */
  trigger: string | number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reducedMotion = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const first = useRef(true);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (reducedMotion) return;
    const animation = Animated.sequence([
      Animated.timing(scale, {
        toValue: 1.08,
        duration: motion.duration.quick / 2,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration: motion.duration.base,
        easing: Easing.bezier(back[0], back[1], back[2], back[3]),
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [trigger, reducedMotion, scale]);

  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>;
}
