import { ActivityIndicator, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, EDGE, fonts, ink, palette, radius, spacing } from "@/theme";
import type { IoniconName } from "@/types";
import { ScalePress } from "./ScalePress";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "dark";

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IoniconName;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  /** Override the spoken label when the visible text isn't self-explanatory. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

/**
 * The shared button: a thick slab standing on its own darker edge. Pressed, the
 * face sinks into the edge. Ghost is the one flat variant.
 *
 * Accessibility is owned here so every caller gets it for free: a `button`
 * role, a spoken label (the visible text unless overridden), and an accurate
 * disabled/busy state. While `loading`, the button announces itself as busy and
 * refuses presses — the spinner replaces the label visually, so without this a
 * screen reader would still offer a tappable, unlabelled control.
 *
 * The press animation lives in {@link ScalePress} and never gates the press
 * handler; real double-submit protection belongs to the action/state layer.
 */
export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  disabled,
  loading,
  style,
  accessibilityLabel,
  accessibilityHint,
}: ButtonProps) {
  const isDisabled = Boolean(disabled);
  const isBusy = Boolean(loading);
  const paint = isDisabled && variant !== "ghost" ? RESTING : PAINT[variant];

  return (
    <ScalePress
      onPress={onPress}
      disabled={isDisabled}
      busy={isBusy}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      edge={paint.edge ? { color: paint.edge, depth: EDGE.button } : undefined}
      style={[
        styles.base,
        { backgroundColor: paint.face },
        variant === "secondary" ? styles.outlined : {},
        isBusy || (isDisabled && variant === "ghost") ? styles.disabled : {},
        style ?? {},
      ]}
    >
      <View style={[styles.content, loading && { opacity: 0 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {icon ? <Ionicons name={icon} size={20} color={paint.ink} /> : null}
          <Text style={[styles.label, { color: paint.ink }]}>{label}</Text>
      </View>
      {loading ? <ActivityIndicator style={StyleSheet.absoluteFillObject} color={paint.ink} /> : null}
    </ScalePress>
  );
}

/** A control that cannot be pressed yet: clay, like a medal not earned. */
const RESTING = { face: colors.border, ink: colors.textFaint, edge: colors.edge };

/** Face, label and edge of each variant. */
const PAINT: Record<Variant, { face: string; ink: string; edge?: string }> = {
  primary: { face: colors.action, ink: colors.onAction, edge: colors.actionEdge },
  secondary: { face: colors.surface, ink: colors.text, edge: colors.edge },
  ghost: { face: "transparent", ink: colors.primary },
  danger: { face: ink.coral, ink: colors.surface, edge: palette.emberDeep },
  /* Finish: the one action that ends something, so it is the darkest. */
  dark: { face: palette.night, ink: colors.onNight, edge: palette.nightDeep },
};

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.md + 2,
    // Minimum practical touch target, preserved at large font sizes.
    minHeight: 58,
  },
  outlined: { borderWidth: 1.5, borderColor: colors.edge },
  label: {
    fontFamily: fonts.heading,
    flexShrink: 1,
    textAlign: "center",
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  content: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, maxWidth: "100%" },
  disabled: {
    opacity: 0.45,
  },
});
