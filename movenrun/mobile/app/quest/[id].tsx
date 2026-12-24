import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { PageFoot } from "@/components/PageFoot";
import { PageHero } from "@/components/PageHero";
import { Screen } from "@/components/Screen";
import { ScreenHeader } from "@/components/ScreenHeader";
import { StatStrip } from "@/components/StatStrip";
import { avatar, colors, palette, radius, shadows, spacing, type } from "@/theme";
import { artForIcon } from "@/lib/art";
import { formatQuestDuration } from "@/lib/questText";
import { questService } from "@/services/questService";
import { useIsCompletedToday } from "@/store/useGameStore";
import { tapFeedback } from "@/lib/haptics";

export default function QuestDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const quest = questService.getQuestById(id ?? "");
  const completedToday = useIsCompletedToday(id ?? "");

  if (!quest) {
    return (
      <Screen>
        <ScreenHeader title="Warmup" />
        <View style={styles.missing}>
          <EmptyState
            icon="search-outline"
            title="That warmup isn't here"
            message="It may have moved. Pick another one from the list."
            actionLabel="Back to warmups"
            onAction={() => router.back()}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen edgeTop={false} nightTop style={styles.page}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <PageHero title="Warmup" headline={quest.title} detail={quest.description} art={artForIcon(quest.icon) ?? "stretch"}>
          <StatStrip
            onNight
            stats={[
              { value: formatQuestDuration(quest.durationSeconds), label: "time" },
              { value: quest.difficulty, label: "effort" },
              { value: `+${quest.xpReward}`, label: "XP", tint: palette.sun },
            ]}
          />
        </PageHero>

        <View style={styles.body}>
          <Text style={styles.section}>How it works</Text>
          <View style={styles.steps}>
            {quest.instructions.map((step, i) => (
              <View key={i} style={[styles.step, i > 0 ? styles.stepLine : null]}>
                <View style={styles.stepNum}>
                  <Text style={styles.stepNumText} maxFontSizeMultiplier={1.2}>{i + 1}</Text>
                </View>
                <Text style={styles.stepText}>{step}</Text>
              </View>
            ))}
          </View>
        </View>
        <PageFoot />
      </ScrollView>

      <View style={styles.footer}>
        {completedToday ? (
          <>
            <Button label="Done for today" icon="checkmark-done" disabled onPress={() => {}} />
            <Text style={styles.doneHint}>You have this warmup's XP for today. It opens again tomorrow.</Text>
          </>
        ) : (
          <Button
            label="Start warmup"
            icon="play"
            onPress={() => {
              tapFeedback();
              router.push({ pathname: "/active", params: { id: quest.id } });
            }}
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0 },
  scroll: { flexGrow: 1, gap: spacing.lg },
  body: { paddingHorizontal: spacing.lg, gap: spacing.md },
  section: { ...type.title, fontSize: 21, lineHeight: 26 },
  steps: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: spacing.lg, ...shadows.card },
  step: { flexDirection: "row", gap: spacing.md, alignItems: "center", paddingVertical: spacing.md },
  stepLine: { borderTopWidth: 1.5, borderTopColor: colors.border },
  stepNum: { ...avatar(36), backgroundColor: palette.mint },
  stepNumText: { ...type.heading, color: colors.primary },
  stepText: { ...type.body, flex: 1, color: colors.text },
  footer: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  doneHint: { ...type.caption, textAlign: "center" },
  missing: { flex: 1, justifyContent: "center" },
});
