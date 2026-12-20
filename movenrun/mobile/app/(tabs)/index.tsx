import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen } from "@/components/Screen";
import { AreaMap } from "@/components/AreaMap";
import { Button } from "@/components/Button";
import { TaskRow } from "@/components/TaskRow";
import { SectionHeader } from "@/components/SectionHeader";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { NotificationBell } from "@/components/NotificationBell";
import { MissionCard } from "@/components/MissionCard";
import { MeterRow } from "@/components/MeterRow";
import { colors, fonts, palette, radius, shadows, spacing, type } from "@/theme";
import { useGameStore } from "@/store/useGameStore";
import { useSessionStart } from "@/hooks/useSessionStart";
import { getLevelInfo } from "@/lib/leveling";
import { tapFeedback } from "@/lib/haptics";
import {
  boardInputFromState,
  buildTodayBoard,
  xpEarnedToday,
  unsettledMovementXpToday,
  type Task,
  type TaskAction,
} from "@/lib/tasks";

/**
 * Play — the map first, then today's quest.
 *
 * The screen decides nothing. It reads state, hands it to `buildTodayBoard`,
 * and renders what comes back, so the "exactly one primary action" rule stays
 * in lib/tasks.ts where it can be tested.
 *
 * Layout follows the Routes reference: the player's own map fills the top of
 * the screen with a few floating chips, and a sheet underneath carries the
 * quest and the one primary action. Every number on it comes from the store;
 * nothing here is sample data.
 */
export default function TodayScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { dailyQuest, dailyCompletedToday } = useSessionStart();

  const streak = useGameStore((s) => s.streak);
  const history = useGameStore((s) => s.history);
  const zones = useGameStore((s) => s.zones);
  const selectedClubId = useGameStore((s) => s.selectedClubId);
  const totalXp = useGameStore((s) => s.totalXp);

  /* Every derivation lives in lib/tasks.ts, so it can be unit-tested. Doing it
     inline here is how "Move today" once counted an indoor warmup quest as a
     movement session — a rule no test could reach. */
  const boardInput = boardInputFromState({
    history,
    zones,
    dailyQuestTitle: dailyQuest.title,
    dailyQuestXp: dailyQuest.xpReward,
    dailyQuestDone: dailyCompletedToday,
    hasClub: selectedClubId != null,
  });
  const board = buildTodayBoard(boardInput);
  const movementXp = useGameStore((s) => s.movementXp);
  const xpToday = xpEarnedToday(history, undefined, movementXp);
  const xpTodayEstimated = unsettledMovementXpToday(movementXp) > 0;
  const atRiskCount = boardInput.atRiskZoneCount;
  const level = getLevelInfo(totalXp);

  /** Semantic task actions become concrete routes here, and only here. */
  const go = (action: TaskAction) => {
    tapFeedback();
    switch (action) {
      case "move":
        return router.push("/move");
      case "territory":
        return router.push("/territory/map");
      case "clubs":
        return router.push("/clubs");
      case "quest":
        return router.push({ pathname: "/quest/[id]", params: { id: dailyQuest.id } });
    }
  };
  const openTask = (task: Task) => go(task.action);

  /* The map gives up height first: about half the screen, never less than a
     usable floor, so the quest and its action stay reachable at large text. */
  const mapHeight = Math.max(280, Math.round(height * 0.5));

  return (
    <Screen edgeTop={false} style={styles.screen}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <AreaMap hero style={{ height: mapHeight }} overlay={<>
          <View style={[styles.chipRow, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
            <View style={styles.chip} accessibilityRole="header">
              <Text style={styles.wordmark}>MovenRun</Text>
            </View>
            <View style={styles.chipCluster} pointerEvents="box-none">
              <View style={styles.chip} accessibilityLabel={`Level ${level.level}`}>
                <Ionicons name="flash" size={15} color={palette.forest} />
                <Text style={styles.chipText}>Level {level.level}</Text>
              </View>
              <View style={styles.bell}>
                <NotificationBell
                  unread={atRiskCount > 0}
                  onPress={() => {
                    tapFeedback();
                    router.push("/territory/alerts");
                  }}
                />
              </View>
            </View>
          </View>
          <View style={[styles.chip, styles.privacyChip, { top: insets.top + spacing.sm + 54 }]}>
            <Ionicons name="lock-closed-outline" size={14} color={colors.text} />
            <Text style={styles.chipText}>{streak > 0 ? `Only you · ${streak} day streak` : "Only you"}</Text>
          </View>
        </>} />

        <View style={styles.sheet}>
          {board.focus ? <MissionCard task={board.focus} progressLabel={board.progressLabel} onPress={() => openTask(board.focus!)} /> : null}
          <Button label="Start Move" icon="play" onPress={() => go("move")} />
        </View>

        <View style={styles.below}>
          <MeterRow items={[
            { value: `+${xpToday}`, label: xpTodayEstimated ? "XP today (est.)" : "XP today", tone: "gold" },
            { value: zones.length, label: "Preview zones", tone: "green" },
            { value: board.progressLabel, label: "Today's objectives", tone: "neutral" },
          ]} />

          {board.tasks.length > 0 ? (
            <FadeSlideIn delay={STAGGER_MS * 2}>
              <View style={styles.list}>
                <SectionHeader title="Keep exploring" />
                {board.tasks.map((task) => (
                  <TaskRow key={task.id} task={task} onPress={() => openTask(task)} />
                ))}
              </View>
            </FadeSlideIn>
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0 },
  // Extra bottom padding clears the floating tab bar.
  content: { paddingBottom: 120 },
  chipRow: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  chipCluster: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingVertical: 9,
    paddingHorizontal: spacing.md,
    ...shadows.card,
  },
  privacyChip: { position: "absolute", left: spacing.lg },
  bell: { backgroundColor: colors.surface, borderRadius: radius.pill, ...shadows.card },
  wordmark: { fontFamily: fonts.heading, fontSize: 17, color: colors.text },
  chipText: { ...type.captionStrong, fontSize: 13.5, color: colors.text },
  sheet: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.md },
  below: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, gap: spacing.md },
  list: { gap: spacing.sm },
});
