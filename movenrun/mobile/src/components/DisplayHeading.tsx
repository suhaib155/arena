import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, spacing, type } from "@/theme";
import { FadeSlideIn } from "./FadeSlideIn";

export type HeadingAccent = "green" | "blue" | "violet" | "coral";

/* The second line reads as a quieter continuation, not a colour shout. Green
   is the one brand accent; the other tones are kept for call sites but all
   settle on the muted ink. */
const ACCENT_INK: Record<HeadingAccent, string> = {
  green: colors.primary,
  blue: colors.textDim,
  violet: colors.textDim,
  coral: colors.textDim,
};

/**
 * Two-tone page heading from the reels: a small uppercase kicker, a bold first
 * line, and an optional second line in a brand colour that rises in after it.
 */
export function DisplayHeading({
  eyebrow,
  title,
  accent,
  accentTone = "green",
  detail,
  trailing,
}: {
  eyebrow?: string;
  title: string;
  /** Second line, drawn in the accent colour. */
  accent?: string;
  accentTone?: HeadingAccent;
  detail?: string;
  trailing?: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.words}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text accessibilityRole="header" style={styles.title}>
          {title}
          {accent ? <Text style={[styles.accent, { color: ACCENT_INK[accentTone] }]}>{"\n" + accent}</Text> : null}
        </Text>
        {detail ? (
          <FadeSlideIn delay={120} dy={8}>
            <Text style={styles.detail}>{detail}</Text>
          </FadeSlideIn>
        ) : null}
      </View>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm },
  words: { flex: 1, minWidth: 170, gap: spacing.xs },
  eyebrow: { ...type.label, color: colors.textDim },
  title: { ...type.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.6, includeFontPadding: true },
  accent: { fontFamily: "Newsreader_400Regular", fontStyle: "italic" },
  detail: { ...type.body, color: colors.textDim },
});
