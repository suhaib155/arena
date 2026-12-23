import { StyleSheet, Text, View } from "react-native";
import { colors, radius, shadows, spacing, type } from "@/theme";
import type { IoniconName } from "@/types";
import { Button } from "./Button";
import { GameBadge } from "./GameBadge";

interface EmptyStateProps {
  icon: IoniconName;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** Friendly placeholder used wherever a list/section has no data yet. */
export function EmptyState({ icon, title, message, actionLabel, onAction }: EmptyStateProps) {
  return (
    <View style={styles.wrap}>
      <GameBadge icon={icon} size={104} />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} style={styles.action} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.xl,
    alignItems: "center",
    gap: spacing.sm,
    ...shadows.card,
  },
  title: { ...type.title, fontSize: 21, lineHeight: 26, textAlign: "center" },
  message: {
    ...type.body,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  action: { marginTop: spacing.md, alignSelf: "stretch" },
});
