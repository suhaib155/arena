import { memo } from "react";
import { Image, type ImageSourcePropType, type ImageStyle, type StyleProp } from "react-native";
import type { ArtName } from "@/lib/art";

/* Metro needs every require to be static, so the table is spelled out. The
   Record type makes a name without a file a type error. */
const SOURCES: Readonly<Record<ArtName, ImageSourcePropType>> = {
  bell: require("../../assets/art/icons/bell.webp"),
  bolt: require("../../assets/art/icons/bolt.webp"),
  bars: require("../../assets/art/icons/bars.webp"),
  calendar: require("../../assets/art/icons/calendar.webp"),
  cloud: require("../../assets/art/icons/cloud.webp"),
  compass: require("../../assets/art/icons/compass.webp"),
  cup: require("../../assets/art/icons/cup.webp"),
  flag: require("../../assets/art/icons/flag.webp"),
  flame: require("../../assets/art/icons/flame.webp"),
  gear: require("../../assets/art/icons/gear.webp"),
  heart: require("../../assets/art/icons/heart.webp"),
  kettle: require("../../assets/art/icons/kettle.webp"),
  lock: require("../../assets/art/icons/lock.webp"),
  lotus: require("../../assets/art/icons/lotus.webp"),
  magnifier: require("../../assets/art/icons/magnifier.webp"),
  map: require("../../assets/art/icons/map.webp"),
  mat: require("../../assets/art/icons/mat.webp"),
  passport: require("../../assets/art/icons/passport.webp"),
  person: require("../../assets/art/icons/person.webp"),
  phone: require("../../assets/art/icons/phone.webp"),
  pin: require("../../assets/art/icons/pin.webp"),
  route: require("../../assets/art/icons/route.webp"),
  shield: require("../../assets/art/icons/shield.webp"),
  shoe: require("../../assets/art/icons/shoe.webp"),
  stairs: require("../../assets/art/icons/stairs.webp"),
  stretch: require("../../assets/art/icons/stretch.webp"),
  sun: require("../../assets/art/icons/sun.webp"),
  target: require("../../assets/art/icons/target.webp"),
};

/** A 3D icon. Always decoration: the words beside it carry the meaning. */
export const Art = memo(function Art({ name, size = 48, style }: { name: ArtName; size?: number; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={SOURCES[name]}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
      fadeDuration={0}
      accessibilityIgnoresInvertColors
      importantForAccessibility="no"
    />
  );
});
