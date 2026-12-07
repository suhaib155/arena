import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing, type } from "@/theme";
import { ErrorBoundaryCore } from "@/lib/errorBoundaryCore";
import { router } from "expo-router";
import { Button } from "./Button";

/** Full-screen fallback shown when something in the app fails to render. */
function Fallback({ onRetry, onHome }: { onRetry: () => void; onHome: () => void }) {
  return (
    <View style={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">
        Something went wrong
      </Text>
      <Text style={styles.body}>Your progress on this phone is safe. Try again.</Text>
      <View style={styles.actions}>
        <Button label="Try again" onPress={onRetry} />
        <Button label="Go to home" variant="ghost" onPress={onHome} />
      </View>
    </View>
  );
}

export function ErrorBoundary({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundaryCore
      renderFallback={(reset) => (
        <Fallback
          onRetry={reset}
          onHome={() => {
            // A screen that fails every time would bring the fallback back on retry:
            // leave it for home first, then render the app again.
            try {
              router.replace("/");
            } catch {
              // Navigation may not be ready; the reset below still re-renders.
            }
            reset();
          }}
        />
      )}
    >
      {children}
    </ErrorBoundaryCore>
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
  actions: { alignSelf: "stretch", gap: spacing.sm, paddingHorizontal: spacing.xl, paddingTop: spacing.md, borderRadius: radius.lg },
});
