import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Art } from "./Art";
import { LoopMark } from "./LoopMark";
import { artForIcon } from "@/lib/art";
import { ink, tints } from "@/theme";
import type { IoniconName } from "@/types";

export type GameTone = "blue" | "green" | "gold" | "violet" | "neutral";
export const gamePaint = {
  blue: { ink: ink.green, fill: tints.green },
  green: { ink: ink.green, fill: tints.green },
  gold: { ink: ink.gold, fill: tints.gold },
  violet: { ink: ink.violet, fill: tints.violet },
  neutral: { ink: ink.neutral, fill: tints.neutral },
};

/**
 * An identity emblem, never a map or an assertion of an earned achievement.
 * Drawn in 3D when the icon has a counterpart (`lib/art.ts`), otherwise as the
 * plain glyph on a pebble.
 */
export const GameBadge = memo(function GameBadge({ icon, tone = "green", size = 48, label, locked = false }: {
  icon: IoniconName; tone?: GameTone; size?: number; label?: string; locked?: boolean;
}) {
  const paint = gamePaint[locked ? "neutral" : tone];
  const art = locked ? "lock" : artForIcon(icon);
  return <View style={[styles.frame, { width: size, height: size }]} accessible={!!label} accessibilityLabel={label} importantForAccessibility={label ? "yes" : "no-hide-descendants"}>
    {art ? <Art name={art} size={size} /> : <>
      <LoopMark size={size} color={paint.fill} />
      <View style={styles.center}><Ionicons name={icon} size={size * .48} color={paint.ink} /></View>
    </>}
  </View>;
});
const styles = StyleSheet.create({ frame: { alignItems: "center", justifyContent: "center" }, center: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" } });
