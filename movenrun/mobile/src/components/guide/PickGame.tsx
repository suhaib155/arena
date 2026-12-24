import { useEffect, useRef, useState } from "react";
import { Animated, Image, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ConfettiBurst } from "@/components/ConfettiBurst";
import { LoopFilm } from "@/components/LoopFilm";
import { ScalePress } from "@/components/ScalePress";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { successFeedback, tapFeedback } from "@/lib/haptics";
import { LOOP_LAST_FRAME, LOOP_WALK_END } from "@/lib/loopFilm";
import { WALK_CHOICES, type WalkChoice } from "@/lib/mapGuide";
import { colors, ink, palette, radius, shadows, spacing, type } from "@/theme";
import { SCENE_RATIO } from "./ReadGame";
import type { GameProps } from "./types";

const BACK = require("../../../assets/art/guide/there-and-back.webp");
const FILL_FRAME_MS = 70;

/** Two walks of about the same length, one above the other. A wrong pick
 *  shakes its head and says what that walk is still good for; the right one
 *  fills. */
export function PickGame({ size, onPlayed }: GameProps) {
  const [tried, setTried] = useState<readonly WalkChoice[]>([]);
  const [frame, setFrame] = useState(LOOP_WALK_END);
  const won = tried.includes("round");

  useEffect(() => {
    if (!won || frame >= LOOP_LAST_FRAME) return;
    const timer = setTimeout(() => setFrame(frame + 1), FILL_FRAME_MS);
    return () => clearTimeout(timer);
  }, [won, frame]);

  const pick = (choice: WalkChoice, right: boolean) => {
    if (tried.includes(choice)) return;
    setTried([...tried, choice]);
    if (right) {
      successFeedback();
      onPlayed();
    } else tapFeedback();
  };
  const width = Math.min(size * 0.58, 210);
  const height = width * SCENE_RATIO;

  return (
    <View style={styles.list}>
      {WALK_CHOICES.map(({ choice, label, answer, right }) => {
        const open = tried.includes(choice);
        return (
          <Shake key={choice} on={open && !right}>
            <ScalePress
              onPress={() => pick(choice, right)}
              selected={open}
              accessibilityRole="button"
              accessibilityLabel={open ? `${label}. ${answer}` : label}
              style={[styles.card, open ? (right ? styles.right : styles.wrong) : null]}
            >
              <View style={{ width, height }}>
                {choice === "round"
                  ? <LoopFilm frame={frame} size={width} style={{ marginTop: (height - width) / 2 }} />
                  : <Image source={BACK} style={{ width, height }} fadeDuration={0} />}
              </View>
              <View style={styles.words}>
                <Text style={styles.label}>{label}</Text>
                <Text style={[styles.answer, open ? { color: right ? ink.green : ink.gold } : null]}>{open ? answer : "Tap to choose"}</Text>
              </View>
              {open ? <Ionicons name={right ? "checkmark-circle" : "close-circle"} size={26} color={right ? ink.green : ink.gold} style={styles.mark} /> : null}
            </ScalePress>
            {open && right ? <ConfettiBurst spread={170} /> : null}
          </Shake>
        );
      })}
    </View>
  );
}

function Shake({ on, children }: { on: boolean; children: React.ReactNode }) {
  const reducedMotion = useReducedMotion();
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on || reducedMotion) return;
    const to = (toValue: number) => Animated.timing(x, { toValue, duration: 62, useNativeDriver: true });
    Animated.sequence([to(-9), to(9), to(-6), to(6), to(0)]).start();
  }, [on, reducedMotion, x]);
  return <Animated.View style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  list: { alignSelf: "stretch", gap: spacing.md },
  card: { flexDirection: "row", alignItems: "center", paddingLeft: spacing.xs, paddingRight: spacing.md, borderRadius: radius.xl, backgroundColor: colors.surface, ...shadows.float },
  right: { borderColor: palette.progressGreen, backgroundColor: palette.mint },
  wrong: { borderColor: palette.sun },
  words: { flex: 1, gap: 3 },
  label: { ...type.heading, fontSize: 19, lineHeight: 23 },
  answer: { ...type.captionStrong, fontSize: 14, lineHeight: 18 },
  mark: { position: "absolute", top: spacing.md, right: spacing.md },
});
