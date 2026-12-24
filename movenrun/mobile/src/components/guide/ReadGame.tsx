import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LocationDot } from "@/components/map/CurrentLocationMarker";
import { StartDot } from "@/components/map/StartMarker";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { successFeedback, tapFeedback } from "@/lib/haptics";
import { GROUND_SIGN, MAP_SIGNS, type MapSign } from "@/lib/mapGuide";
import { colors, motion, palette, pressFade, radius, spacing, type } from "@/theme";
import type { GameProps } from "./types";

const OPEN = require("../../../assets/art/guide/read.webp");
const CLOSED = require("../../../assets/art/guide/read-done.webp");
/** Height of the drawing for each point of width. */
export const SCENE_RATIO = 569 / 640;
/** The touch area of a dot. On a short phone it shrinks with the picture, so
 *  two dots never share a place. */
const SPOT = 60;

/**
 * Three dots to find on the drawing. Each one turns a card over, and the card
 * shows the very mark the real map uses. With all three found the loop closes
 * and the last card turns by itself.
 */
export function ReadGame({ size, onPlayed }: GameProps) {
  const [found, setFound] = useState<readonly MapSign[]>([]);
  const all = found.length === MAP_SIGNS.length;
  const height = size * SCENE_RATIO;
  const spot = Math.min(SPOT, size * 0.22);

  const find = (sign: MapSign) => {
    if (found.includes(sign)) return;
    const next = [...found, sign];
    setFound(next);
    if (next.length === MAP_SIGNS.length) {
      successFeedback();
      onPlayed();
    } else tapFeedback();
  };

  return (
    <>
      <View style={{ width: size, height }}>
        <Image source={CLOSED} style={[styles.scene, { width: size, height, opacity: all ? 1 : 0 }]} fadeDuration={0} />
        <Image source={OPEN} style={[styles.scene, { width: size, height, opacity: all ? 0 : 1 }]} fadeDuration={0} />
        {MAP_SIGNS.map(({ sign, label, meaning, x, y }) => found.includes(sign) ? null : (
          <Pressable
            key={sign}
            onPress={() => find(sign)}
            accessibilityRole="button"
            accessibilityLabel={`${label}. ${meaning}`}
            style={pressFade([styles.spot, { left: x * size - spot / 2, top: y * height - spot / 2, width: spot, height: spot }])}
          >
            <GlowDot />
          </Pressable>
        ))}
      </View>
      <View style={styles.cards}>
        {MAP_SIGNS.map(({ sign, label, meaning }) => (
          <SignCard key={sign} label={label} meaning={meaning} hidden="Find it" icon="help" open={found.includes(sign)}>
            {sign === "start" ? <StartDot /> : sign === "you" ? <LocationDot /> : <View style={styles.trail} />}
          </SignCard>
        ))}
        <SignCard label={GROUND_SIGN.label} meaning={GROUND_SIGN.meaning} hidden="Opens last" icon="lock-closed" open={all}>
          <View style={styles.ground} />
        </SignCard>
      </View>
    </>
  );
}

function GlowDot() {
  const reducedMotion = useReducedMotion();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reducedMotion) { t.setValue(0.35); return; }
    t.setValue(0);
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reducedMotion, t]);
  return (
    <>
      <Animated.View style={[styles.glow, {
        opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.85, 0] }),
        transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1.25] }) }],
      }]} />
      <View style={styles.dot} />
    </>
  );
}

function SignCard({ label, meaning, hidden, icon, open, children }: {
  label: string;
  meaning: string;
  /** What the card says, and shows, until it turns. */
  hidden: string;
  icon: "help" | "lock-closed";
  open: boolean;
  children: React.ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!open || reducedMotion) return;
    pop.setValue(0.9);
    Animated.spring(pop, { toValue: 1, ...motion.spring }).start();
  }, [open, pop, reducedMotion]);
  return (
    <Animated.View style={[styles.card, open ? styles.cardOpen : null, { transform: [{ scale: pop }] }]} accessible accessibilityLabel={open ? `${label}. ${meaning}` : hidden}>
      <View style={styles.mark}>{open ? children : <Ionicons name={icon} size={20} color={colors.onNightDim} />}</View>
      <View style={styles.words}>
        <Text style={[styles.label, open ? null : styles.dim]}>{open ? label : hidden}</Text>
        {open ? <Text style={styles.meaning}>{meaning}</Text> : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scene: { position: "absolute", left: 0, top: 0 },
  spot: { position: "absolute", alignItems: "center", justifyContent: "center" },
  glow: { position: "absolute", width: SPOT, height: SPOT, borderRadius: SPOT / 2, backgroundColor: palette.sun },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: palette.sun, borderWidth: 4, borderColor: colors.surface },
  cards: { flexDirection: "row", flexWrap: "wrap", alignSelf: "stretch", gap: spacing.sm },
  card: {
    flexGrow: 1,
    flexBasis: "46%",
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: palette.nightLift,
    backgroundColor: palette.nightDeep,
  },
  cardOpen: { backgroundColor: palette.nightLift },
  mark: { width: 42, height: 42, alignItems: "center", justifyContent: "center" },
  words: { flex: 1 },
  label: { ...type.heading, fontSize: 16, lineHeight: 20, color: colors.onNight },
  dim: { color: colors.onNightDim },
  meaning: { ...type.caption, fontSize: 12.5, lineHeight: 16, color: colors.onNightDim },
  /* The recorded line: bright core on its dark casing. */
  trail: { width: 38, height: 13, borderRadius: 7, borderWidth: 3, borderColor: palette.night, backgroundColor: palette.progressGreen, transform: [{ rotate: "-24deg" }] },
  ground: { width: 34, height: 30, borderRadius: 11, borderWidth: 3, borderColor: palette.progressGreen, backgroundColor: `${palette.progressGreen}66` },
});
