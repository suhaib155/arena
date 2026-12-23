import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen } from "@/components/Screen";
import { AreaMap } from "@/components/AreaMap";
import { Button } from "@/components/Button";
import { UnfinishedWalkCard } from "@/components/UnfinishedWalkCard";
import { TaskRow } from "@/components/TaskRow";
import { SectionHeader } from "@/components/SectionHeader";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { NotificationBell } from "@/components/NotificationBell";
import { FirstLoopCard } from "@/components/FirstLoopCard";
import { MissionCard } from "@/components/MissionCard";
import { countMovementSessions } from "@/lib/sessionQuest";
import { MeterRow } from "@/components/MeterRow";
import { Art } from "@/components/Art";
import { Land } from "@/components/Land";
import { LevelRing } from "@/components/LevelRing";
import { StreakWeek } from "@/components/StreakWeek";
import { colors, fonts, radius, shadows, spacing, type } from "@/theme";
import { useGameStore } from "@/store/useGameStore";
import { useSessionStart } from "@/hooks/useSessionStart";
import { getLevelInfo } from "@/lib/leveling";
import { tapFeedback } from "@/lib/haptics";
import { streakWeek } from "@/lib/streakWeek";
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
 * The player's own map fills the top. Before there is a position to centre it
 * on, their land stands there instead: the drawing that grows with their level.
 * Under it come the quest, the one primary action, the week and today's path.
 * Every number comes from the store; nothing here is sample data.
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

  /* The map gives up height first: under half the screen, never less than a
     usable floor, so the quest and its action stay reachable at large text. */
  const mapHeight = Math.max(330, Math.round(height * 0.47));

  return (
    <Screen edgeTop={false} style={styles.screen}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <AreaMap
          hero
          style={{ height: mapHeight }}
          idle={<Land level={level.level} size={Math.min(330, mapHeight - 40)} style={{ marginTop: insets.top + 24 }} />}
          overlay={<View style={[styles.hud, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
            <View style={styles.level}>
              <LevelRing level={level.level} progress={level.progress} size={46} />
              <View>
                <Text style={styles.levelName}>Level {level.level}</Text>
                <Text style={styles.levelXp}>{level.xpIntoLevel} / {level.xpForLevel} XP</Text>
              </View>
            </View>
            <View style={styles.cluster} pointerEvents="box-none">
              <View style={styles.streak} accessible accessibilityLabel={`${streak} day streak`}>
                <Art name="flame" size={30} />
                <Text style={styles.streakText}>{streak}</Text>
              </View>
              <NotificationBell
                unread={atRiskCount > 0}
                onPress={() => {
                  tapFeedback();
                  router.push("/territory/alerts");
                }}
              />
            </View>
          </View>}
        />

        <View style={styles.sheet}>
          <UnfinishedWalkCard />
          {board.focus ? <MissionCard task={board.focus} progressLabel={board.progressLabel} onPress={() => openTask(board.focus!)} /> : null}
          <Button label="Start Move" icon="walk" onPress={() => go("move")} />
        </View>

        <View style={styles.below}>
          <FirstLoopCard movementSessions={countMovementSessions(history)} places={zones.length} />
          <FadeSlideIn delay={STAGGER_MS}>
            <View style={styles.week}>
              <View style={styles.weekHead}>
                <Text style={styles.weekTitle}>{streak > 0 ? `${streak} day streak` : "Start a streak"}</Text>
                <Text style={styles.weekNote}>{streak > 0 ? "Last 7 days" : "Any move or warmup counts"}</Text>
              </View>
              <StreakWeek days={streakWeek(history)} />
            </View>
          </FadeSlideIn>

          {board.tasks.length > 0 ? (
            <FadeSlideIn delay={STAGGER_MS * 2}>
              <View>
                <SectionHeader title="Today's path" trailing={board.progressLabel} />
                {board.tasks.map((task, i) => (
                  <TaskRow key={task.id} task={task} onPress={() => openTask(task)} first={i === 0} last={i === board.tasks.length - 1} />
                ))}
              </View>
            </FadeSlideIn>
          ) : null}

          <MeterRow items={[
            { value: `+${xpToday}`, label: xpTodayEstimated ? "XP today (est.)" : "XP today", tone: "gold" },
            { value: totalXp.toLocaleString(), label: "Total XP" },
            { value: zones.length, label: "Places", tone: "green" },
          ]} />
          <Text style={styles.private}>Your map and routes are visible only to you.</Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0 },
  // Extra bottom padding clears the tab bar.
  content: { paddingBottom: 124 },
  hud: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  level: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingVertical: 5,
    paddingLeft: 6,
    paddingRight: spacing.md,
    ...shadows.card,
  },
  levelName: { ...type.heading, fontSize: 16, lineHeight: 20 },
  levelXp: { ...type.mono, fontSize: 12, lineHeight: 16 },
  cluster: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  streak: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 46,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingLeft: 6,
    paddingRight: spacing.md,
    ...shadows.card,
  },
  streakText: { fontFamily: fonts.display, fontSize: 20, color: colors.text, fontVariant: ["tabular-nums"] },
  sheet: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.md },
  below: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, gap: spacing.xl },
  week: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, ...shadows.card },
  weekHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: spacing.xs },
  weekTitle: { ...type.heading, fontSize: 19 },
  weekNote: { ...type.caption },
  private: { ...type.caption, textAlign: "center", color: colors.textFaint },
});
