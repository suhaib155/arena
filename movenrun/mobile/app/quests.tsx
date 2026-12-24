import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { PageFoot } from "@/components/PageFoot";
import { Screen } from "@/components/Screen";
import { QuestCard } from "@/components/QuestCard";
import { PageHero } from "@/components/PageHero";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { spacing, type } from "@/theme";
import { useSessionStart } from "@/hooks/useSessionStart";
import { tapFeedback } from "@/lib/haptics";

/**
 * The warmup quest library.
 *
 * These used to live at the bottom of Home, below six other sections, which
 * meant the daily quest competed with the movement CTA and the rest were
 * scrolled past. Today's quest is now a task on the board; everything else is
 * here, one tap from Profile, where browsing is the point of the screen.
 */
export default function QuestsScreen() {
  const router = useRouter();
  const { dailyQuest, recommendedQuests, completedTodayIds, dailyCompletedToday } =
    useSessionStart();

  const open = (id: string) => {
    tapFeedback();
    router.push({ pathname: "/quest/[id]", params: { id } });
  };

  return (
    <Screen edgeTop={false} edgeBottom={false} nightTop="short" style={styles.page}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <PageHero
          title="Warmups"
          headline="Move at home today."
          detail="Short sessions for the days you can't get out."
          art="mat"
        />
        <View style={styles.body}>
          <FadeSlideIn>
            <View style={styles.group}>
              <Text style={styles.section}>Today's pick</Text>
              <QuestCard
                quest={dailyQuest}
                featured
                completed={dailyCompletedToday}
                onPress={() => open(dailyQuest.id)}
              />
            </View>
          </FadeSlideIn>

          <View style={styles.group}>
            <Text style={styles.section}>More warmups</Text>
            {recommendedQuests.map((quest, i) => (
              <FadeSlideIn key={quest.id} delay={STAGGER_MS * (1 + Math.min(i, 6))}>
                <QuestCard
                  quest={quest}
                  completed={completedTodayIds.includes(quest.id)}
                  onPress={() => open(quest.id)}
                />
              </FadeSlideIn>
            ))}
          </View>
        </View>
        <PageFoot />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0 },
  scroll: { flexGrow: 1, gap: spacing.lg },
  body: { paddingHorizontal: spacing.lg, gap: spacing.xl },
  group: { gap: spacing.md },
  section: { ...type.title, fontSize: 21, lineHeight: 26 },
});
