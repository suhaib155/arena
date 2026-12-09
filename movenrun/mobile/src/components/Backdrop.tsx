import { memo } from "react";
import { StyleSheet, View } from "react-native";

import { colors, night } from "@/theme";

export type BackdropTone = "sky" | "lavender" | "mint" | "plain" | "night";

/**
 * The page behind every screen. Flat warm paper: depth comes from tonal
 * surfaces and hairlines, not from washes or colour blobs. The tone prop is
 * kept so screens can still ask for the dark page during night sessions.
 */
function BackdropView({ tone = "sky" }: { tone?: BackdropTone }) {
  if (tone === "plain") return null;
  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: tone === "night" ? night.bg : colors.bg }]}
      pointerEvents="none"
    />
  );
}

export const Backdrop = memo(BackdropView);
