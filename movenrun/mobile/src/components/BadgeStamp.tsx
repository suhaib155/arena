import { memo } from "react";
import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, palette } from "@/theme";
import type { BadgeStatus } from "@/lib/zoneCollections";
import type { IoniconName } from "@/types";

/**
 * Stamp artwork for the local collection badges. Metro needs every require to
 * be static, so the table is spelled out; density variants (@2x, @3x) sit next
 * to each file and are picked by the platform. Badges without artwork fall back
 * to their icon on a mint disc.
 *
 * A stamp is decoration for progress the app already counts. It carries no
 * reward, rarity or value.
 */
const STAMPS: Readonly<Record<string, ImageSourcePropType>> = {
  "first-route": require("../../assets/stamps/stamp-first-route.png"),
  "first-capture": require("../../assets/stamps/stamp-first-capture.png"),
  "first-defend": require("../../assets/stamps/stamp-first-defend.png"),
  "keep-3": require("../../assets/stamps/stamp-keep-3.png"),
  "keep-5": require("../../assets/stamps/stamp-keep-5.png"),
  "keep-10": require("../../assets/stamps/stamp-keep-10.png"),
  "first-fortify": require("../../assets/stamps/stamp-first-fortify.png"),
  "defend-3": require("../../assets/stamps/stamp-defend-3.png"),
  "all-healthy": require("../../assets/stamps/stamp-all-healthy.png"),
  "strong-trust": require("../../assets/stamps/stamp-strong-trust.png"),
  "clean-3": require("../../assets/stamps/stamp-clean-3.png"),
  "passport-building": require("../../assets/stamps/stamp-passport.png"),
  "territory-mapped": require("../../assets/stamps/stamp-territory-mapped.png"),
};
const LOCKED_STAMP: ImageSourcePropType = require("../../assets/stamps/stamp-locked.png");

/** Opacity of a stamp the player is working towards. */
const IN_PROGRESS_OPACITY = 0.55;

export const BadgeStamp = memo(function BadgeStamp({ id, icon, status, size = 40 }: {
  id: string;
  icon: string;
  status: BadgeStatus;
  size?: number;
}) {
  const art = status === "locked" ? LOCKED_STAMP : STAMPS[id];
  const box = { width: size, height: size };
  if (!art) {
    return (
      <View style={[styles.fallback, box, { borderRadius: size / 2 }]} importantForAccessibility="no-hide-descendants">
        <Ionicons name={icon as IoniconName} size={size * 0.45} color={palette.forest} />
      </View>
    );
  }
  return (
    <Image
      source={art}
      style={[box, status === "in-progress" && { opacity: IN_PROGRESS_OPACITY }]}
      resizeMode="contain"
      accessibilityIgnoresInvertColors
      importantForAccessibility="no"
    />
  );
});

const styles = StyleSheet.create({
  fallback: { alignItems: "center", justifyContent: "center", backgroundColor: palette.mint, borderWidth: 1, borderColor: colors.border },
});
