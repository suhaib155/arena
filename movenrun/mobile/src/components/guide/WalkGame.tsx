import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, PanResponder, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Art } from "@/components/Art";
import { Button } from "@/components/Button";
import { ConfettiBurst } from "@/components/ConfettiBurst";
import { LoopFilm } from "@/components/LoopFilm";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useScreenReader } from "@/hooks/useScreenReader";
import { successFeedback, tapFeedback } from "@/lib/haptics";
import { LOOP_LAST_FRAME, LOOP_WALK_END } from "@/lib/loopFilm";
import { colors, palette, radius, type } from "@/theme";
import type { GameProps } from "./types";

const THUMB = 68;
const PAD = 6;
const FILL_FRAME_MS = 55;
/** The last stretch closes by itself, so the thumb need not hit the very end. */
const CLOSE_AT = 0.97;

/**
 * The walk under a thumb: dragging the shoe along the track moves the walker
 * round the block, both ways. At the end the line closes and the block fills.
 */
export function WalkGame({ size, onPlayed }: GameProps) {
  const reducedMotion = useReducedMotion();
  const screenReader = useScreenReader();
  const byButton = reducedMotion || screenReader;
  const [frame, setFrame] = useState(0);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (!closed) return;
    if (frame >= LOOP_LAST_FRAME) {
      successFeedback();
      onPlayed();
      return;
    }
    const timer = setTimeout(() => setFrame((f) => Math.max(LOOP_WALK_END, f) + 1), FILL_FRAME_MS);
    return () => clearTimeout(timer);
  }, [closed, frame, onPlayed]);

  return (
    <>
      <View>
        <LoopFilm frame={frame} size={size} />
        {frame >= LOOP_LAST_FRAME ? <ConfettiBurst spread={210} /> : null}
      </View>
      {closed ? (
        <View key="done" style={[styles.track, styles.arrived]}>
          <Ionicons name="checkmark-circle" size={26} color={colors.onAction} />
          <Text style={styles.arrivedText}>All the way round</Text>
        </View>
      ) : byButton ? (
        <View style={styles.button}><Button label="Walk the loop" variant="secondary" icon="walk" onPress={() => { setFrame(LOOP_LAST_FRAME); setClosed(true); }} /></View>
      ) : <WalkTrack onWalk={setFrame} onArrive={() => setClosed(true)} />}
    </>
  );
}

function WalkTrack({ onWalk, onArrive }: { onWalk(frame: number): void; onArrive(): void }) {
  const [touched, setTouched] = useState(false);
  const reach = useRef(1);
  const share = useRef(0);
  const from = useRef(0);
  const lastFrame = useRef(0);
  const x = useRef(new Animated.Value(0)).current;
  const nudge = useRef(new Animated.Value(0)).current;
  const calls = useRef({ onWalk, onArrive });
  calls.current = { onWalk, onArrive };

  /* Until it is touched the shoe leans forward now and then. */
  useEffect(() => {
    if (touched) { nudge.setValue(0); return; }
    const lean = (toValue: number, delay = 0) => Animated.timing(nudge, { toValue, delay, duration: 320, easing: Easing.inOut(Easing.quad), useNativeDriver: false });
    const loop = Animated.loop(Animated.sequence([lean(16, 700), lean(0), lean(16), lean(0)]));
    loop.start();
    return () => loop.stop();
  }, [nudge, touched]);

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { from.current = share.current; setTouched(true); },
    onPanResponderMove: (_, g) => {
      share.current = Math.max(0, Math.min(1, from.current + g.dx / reach.current));
      x.setValue(share.current * reach.current);
      const frame = Math.round(share.current * LOOP_WALK_END);
      if (frame !== lastFrame.current) {
        if (frame % 3 === 0) tapFeedback();
        lastFrame.current = frame;
        calls.current.onWalk(frame);
      }
      if (share.current >= CLOSE_AT) calls.current.onArrive();
    },
  }), [x]);

  return (
    <View
      style={styles.track}
      onLayout={(e) => { reach.current = Math.max(1, e.nativeEvent.layout.width - THUMB - PAD * 2); }}
      {...pan.panHandlers}
      accessible
      accessibilityLabel="Drag the shoe to walk"
    >
      <Animated.View style={[styles.walked, { transform: [{ translateX: x }] }]} />
      {touched ? null : (
        <View style={styles.hint}>
          <Text style={styles.hintText}>Drag me</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.onNightDim} />
          <Ionicons name="chevron-forward" size={18} color={colors.onNightDim} style={styles.chevron} />
        </View>
      )}
      <Animated.View style={[styles.thumb, { transform: [{ translateX: Animated.add(x, nudge) }] }]}>
        <Art name="shoe" size={52} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  /* All three share one height, so the picture stays put when they swap. */
  button: { alignSelf: "stretch", height: THUMB + PAD * 2, justifyContent: "center" },
  arrived: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: palette.progressGreen, borderColor: palette.progressGreen },
  arrivedText: { ...type.heading, color: colors.onAction },
  track: {
    alignSelf: "stretch",
    height: THUMB + PAD * 2,
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: palette.nightDeep,
    borderWidth: 2,
    borderColor: palette.nightLift,
    overflow: "hidden",
  },
  /* As wide as the track and parked to its left: it follows the thumb in. */
  walked: { position: "absolute", top: 0, bottom: 0, right: "100%", width: "100%", marginRight: -(THUMB / 2 + PAD), backgroundColor: palette.progressGreen },
  hint: { position: "absolute", left: THUMB + PAD, right: 0, flexDirection: "row", alignItems: "center", justifyContent: "center" },
  hintText: { ...type.heading, color: colors.onNight, marginRight: 6 },
  chevron: { marginLeft: -9 },
  thumb: {
    width: THUMB - 4,
    height: THUMB - 4,
    marginLeft: PAD,
    borderRadius: THUMB / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderBottomWidth: 4,
    borderColor: colors.edge,
  },
});
