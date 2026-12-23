import { memo } from "react";
import { Image, type ImageSourcePropType } from "react-native";
import type { BadgeStatus } from "@/lib/zoneCollections";

/**
 * Medal artwork for the local collection badges, in two versions: the painted
 * medal, and the same shape in bare clay for one that is not earned yet. Metro
 * needs every require to be static, so the table is spelled out.
 *
 * A medal is decoration for progress the app already counts. It carries no
 * reward, rarity or value.
 */
const MEDALS: Readonly<Record<string, readonly [earned: ImageSourcePropType, clay: ImageSourcePropType]>> = {
  "first-route": [require("../../assets/art/medals/first-route.webp"), require("../../assets/art/medals/first-route-clay.webp")],
  "first-capture": [require("../../assets/art/medals/first-capture.webp"), require("../../assets/art/medals/first-capture-clay.webp")],
  "first-defend": [require("../../assets/art/medals/first-defend.webp"), require("../../assets/art/medals/first-defend-clay.webp")],
  "keep-3": [require("../../assets/art/medals/keep-3.webp"), require("../../assets/art/medals/keep-3-clay.webp")],
  "keep-5": [require("../../assets/art/medals/keep-5.webp"), require("../../assets/art/medals/keep-5-clay.webp")],
  "keep-10": [require("../../assets/art/medals/keep-10.webp"), require("../../assets/art/medals/keep-10-clay.webp")],
  "first-fortify": [require("../../assets/art/medals/first-fortify.webp"), require("../../assets/art/medals/first-fortify-clay.webp")],
  "defend-3": [require("../../assets/art/medals/defend-3.webp"), require("../../assets/art/medals/defend-3-clay.webp")],
  "all-healthy": [require("../../assets/art/medals/all-healthy.webp"), require("../../assets/art/medals/all-healthy-clay.webp")],
  "strong-trust": [require("../../assets/art/medals/strong-trust.webp"), require("../../assets/art/medals/strong-trust-clay.webp")],
  "clean-3": [require("../../assets/art/medals/clean-3.webp"), require("../../assets/art/medals/clean-3-clay.webp")],
  "passport-building": [require("../../assets/art/medals/passport-building.webp"), require("../../assets/art/medals/passport-building-clay.webp")],
  "territory-mapped": [require("../../assets/art/medals/territory-mapped.webp"), require("../../assets/art/medals/territory-mapped-clay.webp")],
  "routes-reviewed": [require("../../assets/art/medals/routes-reviewed.webp"), require("../../assets/art/medals/routes-reviewed-clay.webp")],
  "proof-shared": [require("../../assets/art/medals/proof-shared.webp"), require("../../assets/art/medals/proof-shared-clay.webp")],
  "join-club": [require("../../assets/art/medals/join-club.webp"), require("../../assets/art/medals/join-club-clay.webp")],
  "club-contribution": [require("../../assets/art/medals/club-contribution.webp"), require("../../assets/art/medals/club-contribution-clay.webp")],
};

export const BadgeStamp = memo(function BadgeStamp({ id, status, size = 40 }: {
  id: string;
  /** Kept for callers that list badges with their glyph. */
  icon?: string;
  status: BadgeStatus;
  size?: number;
}) {
  const art = MEDALS[id] ?? MEDALS["first-route"];
  return (
    <Image
      source={status === "unlocked" ? art[0] : art[1]}
      style={{ width: size, height: size }}
      resizeMode="contain"
      fadeDuration={0}
      accessibilityIgnoresInvertColors
      importantForAccessibility="no"
    />
  );
});
