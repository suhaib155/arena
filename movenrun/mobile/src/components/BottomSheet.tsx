import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { colors, palette, pressFade, radius, spacing } from "@/theme";

/** A sheet that rises over a dimmed screen. Android Back and a tap outside
 *  both close it. */
export function BottomSheet({ visible, onClose, closeLabel = "Close", children }: {
  visible: boolean;
  onClose(): void;
  closeLabel?: string;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType={reducedMotion ? "none" : "slide"} onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top + spacing.lg }]}>
        <Pressable style={pressFade(StyleSheet.absoluteFill)} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} />
        <ScrollView style={styles.sheet} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
          bounces={false} accessibilityViewIsModal importantForAccessibility="yes">
          <View style={styles.grip} />
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(6,42,30,0.72)" },
  sheet: { flexGrow: 0, backgroundColor: colors.bg, borderTopLeftRadius: radius.xl + 6, borderTopRightRadius: radius.xl + 6 },
  content: { padding: spacing.lg, paddingTop: spacing.md, gap: spacing.lg },
  grip: { alignSelf: "center", width: 44, height: 5, borderRadius: radius.pill, backgroundColor: palette.dustGray },
});
