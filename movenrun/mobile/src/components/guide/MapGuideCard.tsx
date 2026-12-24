import { Image, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ScalePress } from "@/components/ScalePress";
import { SkyScene } from "@/components/SkyScene";
import { GUIDE_STEPS } from "@/lib/mapGuide";
import { colors, EDGE, palette, radius, spacing, type } from "@/theme";

const ISLAND = require("../../../assets/art/guide/read-done.webp");

/** The door to the map guide: the block itself, with one button. */
export function MapGuideCard({ onPress }: { onPress(): void }) {
  return (
    <ScalePress to={0.98} onPress={onPress} style={styles.card} accessibilityRole="button" accessibilityLabel="Map guide" accessibilityHint={`${GUIDE_STEPS.length} tiny games about your map`}>
      <SkyScene time="night" style={StyleSheet.absoluteFill} />
      <View style={styles.words}>
        <Text style={styles.title}>How your map works</Text>
        <Text style={styles.detail}>{GUIDE_STEPS.length} tiny games, about a minute</Text>
        <View style={styles.play}>
          <Ionicons name="play" size={16} color={colors.onAction} />
          <Text style={styles.playText}>Play the guide</Text>
        </View>
      </View>
      <Image source={ISLAND} style={styles.island} resizeMode="contain" fadeDuration={0} />
    </ScalePress>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 168, flexDirection: "row", alignItems: "center", borderRadius: radius.xl, overflow: "hidden", backgroundColor: palette.night, borderBottomWidth: EDGE.card, borderColor: palette.nightDeep },
  words: { flex: 1, padding: spacing.lg, gap: spacing.xs },
  title: { ...type.title, fontSize: 23, lineHeight: 27, color: colors.onNight },
  detail: { ...type.caption, fontSize: 14, color: colors.onNightDim },
  play: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 9, borderRadius: radius.pill, backgroundColor: colors.action },
  playText: { ...type.heading, fontSize: 15, lineHeight: 19, color: colors.onAction },
  island: { width: 176, height: 160, marginRight: -26 },
});
