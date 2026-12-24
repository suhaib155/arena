import { useState } from "react";
import { Image, StyleSheet, View, useWindowDimensions } from "react-native";
import { Art } from "./Art";

const TOWN = require("../../assets/art/sky/town.webp");
const DAWN = require("../../assets/art/sky/dawn.webp");
/** Height of the drawing for each point of width. */
const TOWN_RATIO = 800 / 1440;

/**
 * The end of a page: a small town on green hills, drawn across the full width.
 * It grows to take whatever room a short page leaves, so a page never ends in
 * an empty stretch. Decoration only; it is not a map.
 *
 * Use it last inside a `ScrollView` whose content has `flexGrow: 1` and no
 * bottom padding.
 */
export function PageFoot() {
  const { width } = useWindowDimensions();
  const town = Math.round(Math.min(width, 560) * TOWN_RATIO);
  /* A cloud is drawn only where all of it fits, never as a cut-off strip. */
  const [height, setHeight] = useState(0);
  const near = { size: 92, bottom: town + 34 };
  const far = { size: 64, bottom: town + 78 };
  return (
    <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)} style={[styles.root, { minHeight: town + 28 }]} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Image source={DAWN} style={styles.dawn} resizeMode="stretch" fadeDuration={0} />
      {height >= near.bottom + near.size ? <Art name="cloud" size={near.size} style={[styles.cloud, { left: -18, bottom: near.bottom }]} /> : null}
      {height >= far.bottom + far.size ? <Art name="cloud" size={far.size} style={[styles.cloud, { right: 26, bottom: far.bottom }]} /> : null}
      <Image source={TOWN} style={{ width: "100%", height: town }} resizeMode="cover" fadeDuration={0} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, justifyContent: "flex-end", overflow: "hidden" },
  dawn: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
  cloud: { position: "absolute" },
});
