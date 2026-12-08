import { memo, useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { boardColors, colors, palette, radius, shadows, spacing, type } from "@/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { agoLabel, type AlertKind, type BoardAlert } from "@/lib/territoryBoard";

const ICON: Record<AlertKind, { name: keyof typeof Ionicons.glyphMap; color: string }> = {
  raid: { name: "flash", color: boardColors.contested },
  nearby: { name: "navigate", color: palette.baseBlue },
  shield: { name: "shield-checkmark", color: colors.primary },
  won: { name: "flag", color: colors.primary },
  rank: { name: "trending-up", color: palette.moveGold },
};

interface AlertStackProps {
  alerts: readonly BoardAlert[];
  /** How long each alert stays before the next slides in, ms. */
  holdMs?: number;
}

/**
 * One small alert at a time over the map, the newest first. Each slides in,
 * holds, and gives way to the next; Reduce Motion swaps without movement.
 */
function AlertStackView({ alerts, holdMs = 4200 }: AlertStackProps) {
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const enter = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (alerts.length === 0) return;
    enter.setValue(reducedMotion ? 1 : 0);
    const anim = reducedMotion
      ? null
      : Animated.timing(enter, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    anim?.start();
    const t = setTimeout(() => setIndex((i) => (i + 1) % alerts.length), holdMs);
    return () => {
      anim?.stop();
      clearTimeout(t);
    };
  }, [index, alerts.length, holdMs, reducedMotion, enter]);

  const alert = alerts[index];
  if (!alert) return null;
  const icon = ICON[alert.kind];
  const translateY = enter.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] });

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[styles.pill, { opacity: enter, transform: [{ translateY }] }]}
    >
      <Ionicons name={icon.name} size={16} color={icon.color} />
      <Text style={styles.text} numberOfLines={1}>{alert.text}</Text>
      <Text style={styles.ago}>{agoLabel(alert.ago)}</Text>
      {alerts.length > 1 ? <Text style={styles.count}>{index + 1}/{alerts.length}</Text> : null}
    </Animated.View>
  );
}

export const AlertStack = memo(AlertStackView);

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    maxWidth: "100%",
    gap: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    ...shadows.float,
  },
  text: { ...type.caption, color: colors.text, flexShrink: 1 },
  ago: { ...type.caption, color: colors.textFaint },
  count: { ...type.caption, fontSize: 10.5, color: colors.textFaint },
});
