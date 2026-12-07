import { ReactNode } from "react";
import { StyleSheet, View, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, night, spacing } from "@/theme";
import { Backdrop, BackdropTone } from "./Backdrop";

interface ScreenProps {
  children: ReactNode;
  /** Apply top safe-area padding (screens without a header want this). */
  edgeTop?: boolean;
  /** Page wash behind the content. Sky by default, like the reels. */
  tone?: BackdropTone;
  style?: ViewStyle;
}

/** Full-bleed page with a soft gradient wash and safe-area handling. */
export function Screen({ children, edgeTop = true, tone = "sky", style }: ScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.root,
        tone === "night" && styles.night,
        { paddingTop: edgeTop ? insets.top : 0, paddingBottom: insets.bottom },
        style,
      ]}
    >
      <Backdrop tone={tone} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.lg,
  },
  night: { backgroundColor: night.bg },
});
