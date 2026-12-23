import { useEffect, useState } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { successFeedback, tapFeedback } from "@/lib/haptics";
import { LOOP_LAST_FRAME, LOOP_WALK_END } from "@/lib/loopFilm";
import { colors, EDGE, palette, pressFade, radius, spacing, type } from "@/theme";
import { Button } from "./Button";
import { ConfettiBurst } from "./ConfettiBurst";
import { LoopFilm } from "./LoopFilm";

/** About 2.4 seconds of holding for the whole way round. */
const WALK_FRAME_MS = 110;
const FILL_FRAME_MS = 48;
/** A small tick every few frames, so the walk is felt under the thumb. */
const TICK_EVERY = 5;

/**
 * The practice loop. While the button is held the walker moves; let go and
 * they wait. When the line meets its start the block fills by itself.
 *
 * With Reduce Motion or a screen reader on, holding is replaced by one button
 * that closes the loop. The scene is a drawing, labelled as a demo.
 */
export function DemoLoop({ closed, onClosed }: { closed: boolean; onClosed(): void }) {
  const reducedMotion = useReducedMotion();
  const [screenReader, setScreenReader] = useState(false);
  const [holding, setHolding] = useState(false);
  const [frame, setFrame] = useState(closed ? LOOP_LAST_FRAME : 0);
  const byButton = reducedMotion || screenReader;

  useEffect(() => {
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled().then((on) => { if (live) setScreenReader(on); }, () => { /* hold stays available */ });
    const sub = AccessibilityInfo.addEventListener("screenReaderChanged", setScreenReader);
    return () => { live = false; sub.remove(); };
  }, []);

  useEffect(() => {
    if (frame >= LOOP_LAST_FRAME) return;
    const filling = frame >= LOOP_WALK_END;
    if (!filling && !holding) return;
    const timer = setTimeout(() => {
      if (!filling && frame % TICK_EVERY === 0) tapFeedback();
      setFrame(frame + 1);
    }, filling ? FILL_FRAME_MS : WALK_FRAME_MS);
    return () => clearTimeout(timer);
  }, [frame, holding]);

  useEffect(() => {
    if (frame < LOOP_LAST_FRAME || closed) return;
    successFeedback();
    AccessibilityInfo.announceForAccessibility("Loop closed");
    onClosed();
  }, [frame, closed, onClosed]);

  return (
    <View style={styles.root}>
      <View>
        <LoopFilm frame={frame} size={330} />
        {closed ? <ConfettiBurst spread={200} /> : null}
        <View style={styles.tag}><Text style={styles.tagText}>Demo</Text></View>
      </View>
      {closed ? null : byButton ? (
        <View style={styles.action}><Button label="Close the loop" onPress={() => setFrame(LOOP_LAST_FRAME)} /></View>
      ) : (
        <Pressable
          onPressIn={() => setHolding(true)}
          onPressOut={() => setHolding(false)}
          accessibilityRole="button"
          accessibilityLabel="Hold to walk"
          style={pressFade([styles.hold, holding ? styles.holdDown : null])}
        >
          <Ionicons name="finger-print" size={30} color={colors.onAction} />
          <Text style={styles.holdText}>{holding ? "Keep holding" : "Hold to walk"}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: "center", alignSelf: "stretch", gap: spacing.md },
  tag: { position: "absolute", top: spacing.md, right: spacing.sm, backgroundColor: palette.sun, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 4 },
  tagText: { ...type.captionStrong, color: colors.onAction },
  action: { alignSelf: "stretch" },
  hold: {
    alignSelf: "stretch",
    minHeight: 84,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    backgroundColor: colors.action,
    borderRadius: radius.xl,
    borderBottomWidth: EDGE.button + 3,
    borderColor: colors.actionEdge,
  },
  /* Pressed in: the slab sinks by its own edge and stays there while held. */
  holdDown: { borderBottomWidth: 0, marginTop: EDGE.button + 3, minHeight: 76 },
  holdText: { ...type.title, color: colors.onAction },
});
