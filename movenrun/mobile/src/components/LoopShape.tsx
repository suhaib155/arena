import { memo, useEffect, useMemo, useRef } from "react";
import { Animated, Easing, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";

import { motion, palette } from "@/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { pathLength } from "@/lib/loopShape";

const AnimatedPath = Animated.createAnimatedComponent(Path);

const bezier = (points: readonly number[]) =>
  Easing.bezier(points[0], points[1], points[2], points[3]);

interface LoopShapeProps {
  /** SVG path in a `size` × `size` box (see `lib/loopShape.ts`). */
  path: string;
  size: number;
  /** Closed loops fill in after the trail is drawn; open paths never fill. */
  closed: boolean;
  color?: string;
  strokeWidth?: number;
  /** Draw the trail, then fill. Off shows the finished shape at once. */
  animate?: boolean;
  /** Wait before drawing, in ms. */
  delay?: number;
  /** How long the trail takes to draw, in ms. */
  drawMs?: number;
  /** Called once when the trail has finished drawing. */
  onDrawn?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * A loop drawn as a line that traces itself, then fills.
 *
 * The replay moment after a session, and the teaching shapes in "How loops
 * work". It draws a normalised shape, never a map: no coordinates reach it.
 * With Reduce Motion on, the finished shape appears with a short fade.
 */
function LoopShapeView({
  path,
  size,
  closed,
  color = palette.pulseGreen,
  strokeWidth = 4,
  animate = true,
  delay = 0,
  drawMs = motion.duration.draw,
  onDrawn,
  style,
}: LoopShapeProps) {
  const reducedMotion = useReducedMotion();
  const length = useMemo(() => Math.max(1, pathLength(path)), [path]);
  const draw = useRef(new Animated.Value(animate ? 0 : 1)).current;
  const fill = useRef(new Animated.Value(animate ? 0 : 1)).current;
  const onDrawnRef = useRef(onDrawn);
  onDrawnRef.current = onDrawn;

  useEffect(() => {
    if (!animate || reducedMotion) {
      draw.setValue(1);
      const fade = Animated.timing(fill, {
        toValue: 1,
        duration: reducedMotion ? 150 : 0,
        useNativeDriver: false,
      });
      fade.start(({ finished }) => { if (finished) onDrawnRef.current?.(); });
      return () => fade.stop();
    }
    draw.setValue(0);
    fill.setValue(0);
    const sequence = Animated.sequence([
      Animated.delay(delay),
      Animated.timing(draw, {
        toValue: 1,
        duration: drawMs,
        easing: bezier(motion.easing.inOut),
        useNativeDriver: false,
      }),
    ]);
    sequence.start(({ finished }) => {
      if (!finished) return;
      onDrawnRef.current?.();
      if (!closed) return;
      Animated.timing(fill, {
        toValue: 1,
        duration: 700,
        easing: bezier(motion.easing.out),
        useNativeDriver: false,
      }).start();
    });
    return () => sequence.stop();
  }, [animate, reducedMotion, delay, drawMs, closed, draw, fill, path]);

  const dashOffset = draw.interpolate({ inputRange: [0, 1], outputRange: [length, 0] });
  const fillOpacity = fill.interpolate({ inputRange: [0, 1], outputRange: [0, 0.28] });

  return (
    <View style={[{ width: size, height: size }, style]} pointerEvents="none">
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* The faint full shape underneath, so the eye knows where the line is going. */}
        <Path
          d={path}
          stroke={color}
          strokeOpacity={0.14}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {closed ? <AnimatedPath d={path} fill={color} fillOpacity={fillOpacity} stroke="none" /> : null}
        <AnimatedPath
          d={path}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          strokeDasharray={`${length} ${length}`}
          strokeDashoffset={dashOffset}
        />
      </Svg>
    </View>
  );
}

export const LoopShape = memo(LoopShapeView);
