import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Art } from "./Art";
import { artForIcon } from "@/lib/art";
import { colors, softTint, tileRadius } from "@/theme";
import type { IoniconName } from "@/types";

/** The leading picture of a row or card: the 3D icon on a pale tile, or the
 *  plain glyph when there is no 3D counterpart. */
export function IconTile({ icon, tint = colors.primary, size = 48 }: { icon: IoniconName; tint?: string; size?: number }) {
  const art = artForIcon(icon);
  return (
    <View
      style={[styles.tile, { width: size, height: size, borderRadius: tileRadius(size), backgroundColor: softTint(tint) }]}
      importantForAccessibility="no-hide-descendants"
    >
      {art ? <Art name={art} size={size * 0.84} /> : <Ionicons name={icon} size={size * 0.46} color={tint} />}
    </View>
  );
}

const styles = StyleSheet.create({ tile: { alignItems: "center", justifyContent: "center" } });
