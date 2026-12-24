import { memo, useEffect, useState } from "react";
import { Image, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from "react-native";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { LOOP_LAST_FRAME } from "@/lib/loopFilm";

const FRAMES: readonly ImageSourcePropType[] = [
  require("../../assets/art/loop/loop-00.webp"),
  require("../../assets/art/loop/loop-01.webp"),
  require("../../assets/art/loop/loop-02.webp"),
  require("../../assets/art/loop/loop-03.webp"),
  require("../../assets/art/loop/loop-04.webp"),
  require("../../assets/art/loop/loop-05.webp"),
  require("../../assets/art/loop/loop-06.webp"),
  require("../../assets/art/loop/loop-07.webp"),
  require("../../assets/art/loop/loop-08.webp"),
  require("../../assets/art/loop/loop-09.webp"),
  require("../../assets/art/loop/loop-10.webp"),
  require("../../assets/art/loop/loop-11.webp"),
  require("../../assets/art/loop/loop-12.webp"),
  require("../../assets/art/loop/loop-13.webp"),
  require("../../assets/art/loop/loop-14.webp"),
  require("../../assets/art/loop/loop-15.webp"),
  require("../../assets/art/loop/loop-16.webp"),
  require("../../assets/art/loop/loop-17.webp"),
  require("../../assets/art/loop/loop-18.webp"),
  require("../../assets/art/loop/loop-19.webp"),
  require("../../assets/art/loop/loop-20.webp"),
  require("../../assets/art/loop/loop-21.webp"),
  require("../../assets/art/loop/loop-22.webp"),
  require("../../assets/art/loop/loop-23.webp"),
  require("../../assets/art/loop/loop-24.webp"),
  require("../../assets/art/loop/loop-25.webp"),
  require("../../assets/art/loop/loop-26.webp"),
];

/**
 * The 3D park loop: a walker draws a green line round a block, the line meets
 * its start, and the block fills and lifts. A drawing, never a map.
 *
 * Every frame stays mounted and only opacity changes, because swapping an
 * Image's source shows a blank for a moment on Android.
 */
export const LoopFilm = memo(function LoopFilm({ frame, size, style }: {
  frame: number;
  size: number;
  style?: StyleProp<ViewStyle>;
}) {
  const shown = Math.max(0, Math.min(LOOP_LAST_FRAME, Math.round(frame)));
  return (
    <View style={[{ width: size, height: size }, style]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {FRAMES.map((source, i) => <Frame key={i} source={source} size={size} on={i === shown} />)}
    </View>
  );
});

const Frame = memo(function Frame({ source, size, on }: { source: ImageSourcePropType; size: number; on: boolean }) {
  return (
    <Image source={source} style={[styles.frame, { width: size, height: size, opacity: on ? 1 : 0 }]}
      resizeMode="contain" resizeMethod="resize" fadeDuration={0} />
  );
});

/**
 * Plays frames `from`..`to`, then either stops or rests and starts again. With
 * Reduce Motion on it goes straight to `to`.
 */
export function useLoopFrames({ from = 0, to = LOOP_LAST_FRAME, frameMs = 70, restMs, playing = true }: {
  from?: number;
  to?: number;
  frameMs?: number;
  /** Set to repeat: how long the last frame rests before the film restarts. */
  restMs?: number;
  /** False holds the film, for a screen that is covered. It then starts over. */
  playing?: boolean;
} = {}): number {
  const reducedMotion = useReducedMotion();
  const [frame, setFrame] = useState(from);
  useEffect(() => {
    if (reducedMotion) {
      setFrame(to);
      return;
    }
    if (!playing) return;
    let timer: ReturnType<typeof setTimeout>;
    let at = from;
    const step = () => {
      setFrame(at);
      if (at < to) {
        at += 1;
        timer = setTimeout(step, frameMs);
      } else if (restMs !== undefined) {
        at = from;
        timer = setTimeout(step, restMs);
      }
    };
    step();
    return () => clearTimeout(timer);
  }, [reducedMotion, from, to, frameMs, restMs, playing]);
  return frame;
}

const styles = StyleSheet.create({ frame: { position: "absolute", left: 0, top: 0 } });
