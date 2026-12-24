import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { categoryColor, colors, ink, palette, radius, shadows, softTint, spacing, type } from "@/theme";
import { formatQuestDuration } from "@/lib/questText";
import type { Quest } from "@/types";
import { IconTile } from "./IconTile";
import { ScalePress } from "./ScalePress";

interface QuestCardProps {
  quest: Quest;
  onPress: () => void;
  /** Larger treatment for the daily quest. */
  featured?: boolean;
  /** The quest is already done this local day. */
  completed?: boolean;
}

export function QuestCard({ quest, onPress, featured = false, completed = false }: QuestCardProps) {
  const duration = formatQuestDuration(quest.durationSeconds);
  return (
    <ScalePress
      onPress={onPress}
      to={0.98}
      style={[styles.card, featured ? styles.featured : {}]}
      accessibilityRole="button"
      accessibilityLabel={`${quest.title}. ${quest.summary}. ${duration}, ${quest.difficulty}, ${completed ? "done today" : `${quest.xpReward} XP`}`}
    >
      <IconTile icon={quest.icon} tint={categoryColor[quest.category] ?? colors.primary} size={featured ? 84 : 64} />
      <View style={styles.body}>
        <Text style={[styles.title, featured ? styles.titleFeatured : null]}>{quest.title}</Text>
        <Text style={styles.summary}>{quest.summary}</Text>
        <View style={styles.meta}>
          <Text style={styles.metaText}>{duration}, {quest.difficulty.toLowerCase()}</Text>
          {completed ? (
            <View style={[styles.chip, styles.done]}>
              <Ionicons name="checkmark" size={14} color={ink.green} />
              <Text style={[styles.chipText, { color: ink.green }]}>Done today</Text>
            </View>
          ) : (
            <View style={styles.chip}>
              <Text style={styles.chipText}>+{quest.xpReward} XP</Text>
            </View>
          )}
        </View>
      </View>
    </ScalePress>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadows.card,
  },
  featured: { borderRadius: radius.xl, padding: spacing.lg, ...shadows.float },
  body: { flex: 1, gap: 2 },
  title: { ...type.heading },
  titleFeatured: { ...type.title, fontSize: 22, lineHeight: 26 },
  summary: { ...type.caption, fontSize: 14, lineHeight: 19 },
  meta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs },
  metaText: { ...type.captionStrong },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: softTint(palette.sun),
    borderRadius: radius.pill,
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
  },
  done: { backgroundColor: softTint(palette.pulseGreen) },
  chipText: { ...type.captionStrong, color: ink.gold },
});
