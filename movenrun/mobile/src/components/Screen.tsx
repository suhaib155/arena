import { ReactNode } from "react";
import { StyleSheet, View, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, palette, spacing } from "@/theme";

interface ScreenProps {
  children: ReactNode;
  /** Apply top safe-area padding (screens without a header want this). */
  edgeTop?: boolean;
  /** For a night hero that scrolls: keeps the strip behind the light system
   *  icons dark once the ivory page has scrolled up under them. The painted
   *  sky stretches with its hero, so a tall or a short hero names itself and
   *  the strip takes the shade the sky has just below it. */
  nightTop?: boolean | "tall" | "short";
  /** False lets a full-width picture run to the bottom edge of the phone. */
  edgeBottom?: boolean;
  style?: ViewStyle;
}

/** Full-bleed dark background with safe-area handling. */
export function Screen({ children, edgeTop = true, nightTop = false, edgeBottom = true, style }: ScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.root,
        { paddingTop: edgeTop ? insets.top : 0, paddingBottom: edgeBottom ? insets.bottom : 0 },
        style,
      ]}
    >
      {children}
      {nightTop ? (
        <View
          pointerEvents="none"
          style={[
            styles.nightTop,
            nightTop === "tall" ? styles.nightTopTall : null,
            nightTop === "short" ? styles.nightTopShort : null,
            { height: insets.top },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  nightTop: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: palette.skyStrip },
  nightTopTall: { backgroundColor: palette.skyStripTall },
  nightTopShort: { backgroundColor: palette.skyStripShort },
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.lg,
  },
});
