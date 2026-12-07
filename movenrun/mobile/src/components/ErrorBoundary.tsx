import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing, type } from "@/theme";
import { ErrorBoundaryCore } from "@/lib/errorBoundaryCore";
import { Button } from "./Button";

/** Full-screen fallback shown when something in the app fails to render. */
function Fallback({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">
        Something went wrong
      </Text>
      <Text style={styles.body}>Your progress on this phone is safe. Try again.</Text>
      <View style={styles.actions}>
        <Button label="Try again" onPress={onRetry} />
      </View>
    </View>
  );
}

export function ErrorBoundary({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundaryCore renderFallback={(reset) => <Fallback onRetry={reset} />}>{children}</ErrorBoundaryCore>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
    gap: spacing.md,
  },
  title: { ...type.title, fontSize: 22, textAlign: "center" },
  body: {
    ...type.body,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    color: colors.textDim,
    paddingHorizontal: spacing.xl,
  },
  actions: { alignSelf: "stretch", paddingHorizontal: spacing.xl, paddingTop: spacing.md, borderRadius: radius.lg },
});
