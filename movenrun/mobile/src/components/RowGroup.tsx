import { Children, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { colors, radius, shadows } from "@/theme";

/** Rows that belong together on one slab, with a line between them. Give the
 *  rows inside it `plain`, so they do not draw a slab of their own. */
export function RowGroup({ children }: { children: ReactNode }) {
  return (
    <View style={styles.slab}>
      {Children.toArray(children).map((row, i) => (
        <View key={i} style={i > 0 ? styles.divided : null}>{row}</View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  slab: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: "hidden", ...shadows.card },
  divided: { borderTopWidth: 1.5, borderTopColor: colors.border },
});
