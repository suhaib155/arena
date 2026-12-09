import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ink, tileRadius, tints } from "@/theme";
import type { IoniconName } from "@/types";

export type GameTone = "blue" | "green" | "gold" | "violet" | "neutral";
export const gamePaint = {
  blue: { ink: ink.blue, fill: tints.blue },
  green: { ink: ink.green, fill: tints.green },
  gold: { ink: ink.gold, fill: tints.gold },
  violet: { ink: ink.violet, fill: tints.violet },
  neutral: { ink: ink.neutral, fill: tints.neutral },
};

/** An identity emblem, never a map or an assertion of an earned achievement. */
export const GameBadge = memo(function GameBadge({ icon, tone = "blue", size = 48, label, locked = false }: {
  icon: IoniconName; tone?: GameTone; size?: number; label?: string; locked?: boolean;
}) {
  const paint = gamePaint[locked ? "neutral" : tone];
  return (
    <View
      style={[styles.tile, { width: size, height: size, borderRadius: tileRadius(size), backgroundColor: paint.fill, borderColor: paint.ink }]}
      accessible={!!label}
      accessibilityLabel={label}
      importantForAccessibility={label ? "yes" : "no-hide-descendants"}
    >
      <Ionicons name={locked ? "lock-closed-outline" : icon} size={size * 0.46} color={paint.ink} />
    </View>
  );
});
const styles = StyleSheet.create({ tile: { alignItems: "center", justifyContent: "center", borderWidth: 1.5 } });
