import type { ReactNode } from "react";
import { Image, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from "react-native";
import { Art } from "./Art";
import { palette } from "@/theme";

const SKY: Readonly<Record<"day" | "night", ImageSourcePropType>> = {
  day: require("../../assets/art/sky/sky-day.webp"),
  night: require("../../assets/art/sky/sky-night.webp"),
};

/** The painted backdrop behind a hero. Decoration only: it is a drawing, and
 *  never stands in for a map. */
export function SkyScene({ time = "day", clouds = time === "day", children, style }: {
  time?: "day" | "night";
  clouds?: boolean;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.root, { backgroundColor: time === "day" ? palette.mint : palette.night }, style]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <Image source={SKY[time]} style={styles.sky} resizeMode="cover" fadeDuration={0} />
        {clouds ? (
          <>
            <Art name="cloud" size={104} style={styles.cloudLeft} />
            <Art name="cloud" size={72} style={styles.cloudRight} />
          </>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: "hidden" },
  sky: { width: "100%", height: "100%" },
  cloudLeft: { position: "absolute", left: -26, top: "30%", opacity: 0.95 },
  cloudRight: { position: "absolute", right: 14, top: "20%", opacity: 0.9 },
});
