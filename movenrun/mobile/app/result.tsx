import { useEffect, useRef } from "react";
import { Animated, Easing, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { GameBadge } from "@/components/GameBadge";
import { CountUpText } from "@/components/CountUpText";
import { RoutePath } from "@/components/RoutePath";
import { ShareCard } from "@/components/ShareCard";
import { Art } from "@/components/Art";
import { ConfettiBurst } from "@/components/ConfettiBurst";
import { LevelRing } from "@/components/LevelRing";
import { NightStatusBar } from "@/components/NightStatusBar";
import { SkyScene } from "@/components/SkyScene";
import { XPBar } from "@/components/XPBar";
import { colors, palette, radius, shadows, spacing, type } from "@/theme";
import { resolveQuestResult } from "@/lib/questResult";
import { formatDuration } from "@/lib/geo";
import { questService } from "@/services/questService";
import { useGameStore, useIsCompletedToday } from "@/store/useGameStore";
import { getLevelInfo } from "@/lib/leveling";
import { useReducedMotion } from "@/hooks/useReducedMotion";

export default function ResultScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id, attemptId } = useLocalSearchParams<{ id: string; attemptId: string }>();
  const quest = questService.getQuestById(id ?? "");
  const attempt = useGameStore((s) => s.questAttempt);
  const hydrated = useGameStore((s) => s._hydrated);
  // Results only present a persisted settlement; opening a route cannot award XP.
  const outcome = attempt && attempt.id === attemptId && attempt.questId === quest?.id ? attempt.outcome : null;
  const pop = useRef(new Animated.Value(0)).current;
  const reducedMotion = useReducedMotion();
  const attemptSettled = attempt === null || attempt.status === "completed" || attempt.status === "abandoned";
  const alreadyAwardedToday = useIsCompletedToday(quest?.id ?? "");

  /**
   * How the result reads. Presentation only — `completionSatisfied` arrives
   * already settled from the store and no reward rule is re-decided here.
   */
  const view = resolveQuestResult({
    questTitle: quest?.title ?? null,
    completionSatisfied: outcome?.completionSatisfied ?? false,
    xpGained: outcome?.xpGained ?? 0,
    activeMs: attempt && attempt.questId === quest?.id ? attempt.activeMs : 0,
    requiredMs: (quest?.durationSeconds ?? 0) * 1000,
    alreadyAwardedToday,
    attemptSettled,
  });

  useEffect(() => {
    if (!outcome?.completionSatisfied) return;
    if (reducedMotion) { pop.setValue(1); return; }
    Animated.timing(pop, {
      toValue: 1,
      duration: 420,
      easing: Easing.out(Easing.back(1.6)),
      useNativeDriver: true,
    }).start();
  }, [outcome, pop, reducedMotion]);

  if (!hydrated) {
    return (
      <Screen>
        <View style={styles.center} />
      </Screen>
    );
  }

  if (!quest || !outcome?.completionSatisfied) {
    /**
     * The unfinished result.
     *
     * Same blocks as the completed one below — crest, title, quest name,
     * reason, XP, progress, actions — sized to their content instead of
     * floating in a centred void. The crest is muted and there is no badge and
     * no pop: a quest that was not completed is not celebrated, and dressing it
     * up as a near-miss would be the screen flattering the player about a rule
     * it just enforced.
     */
    const held = formatDuration(view.progress * (quest?.durationSeconds ?? 0) * 1000);
    const target = formatDuration((quest?.durationSeconds ?? 0) * 1000);
    return (
      <Screen>
        {/* Scrollable content, pinned actions.
            The card is content-sized and its text does not shrink, so at the
            largest supported font on a 320x640 screen a two-line quest title
            plus reason plus progress plus the XP row can exceed the viewport.
            As a plain flex column that clipped, with no way to reach what was
            cut off. The actions stay outside the scroller so they are never the
            thing that scrolls away. */}
        <ScrollView
          style={styles.compactScroll}
          contentContainerStyle={styles.compact}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.resultCard}>
            <View style={styles.crestRow}>
              <GameBadge icon={view.icon as never} tone="neutral" size={72} />
              <View style={styles.crestText}>
                <Text style={styles.resultTitle}>{view.title}</Text>
                {quest ? <Text style={styles.questName} numberOfLines={2}>{quest.title}</Text> : null}
              </View>
            </View>

            <Text style={styles.reason}>{view.reason}</Text>

            {quest && quest.durationSeconds > 0 ? (
              <View style={styles.progressBlock}>
                <RoutePath progress={view.progress} />
                <Text style={styles.progressLabel}>{held} of {target} held</Text>
              </View>
            ) : null}

            <View style={styles.xpRow}>
              <Text style={styles.xpLabel}>XP earned</Text>
              <Text style={styles.xpZero}>{view.xpLabel}</Text>
            </View>
          </View>

        </ScrollView>

        <View style={styles.compactActions}>
          <Button label="Back to Today" icon="home" onPress={() => router.replace("/(tabs)")} />
          {view.retry && quest ? (
            <Button
              label="Try again"
              icon="refresh"
              variant="secondary"
              onPress={() => router.replace({ pathname: "/quest/[id]", params: { id: quest.id } })}
            />
          ) : null}
        </View>
      </Screen>
    );
  }

  const level = getLevelInfo(outcome.totalXpAfter);

  const onShare = async () => {
    try {
      await Share.share({
        message:
          `I just completed "${quest.title}" on MovenRun and earned +${outcome.xpGained} XP! ` +
          `Level ${level.level} • ${outcome.streak}-day streak`,
      });
    } catch {
      // User dismissed the share sheet or sharing is unavailable — ignore.
    }
  };

  return (
    <Screen edgeTop={false} nightTop style={styles.screen}>
      <NightStatusBar />
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        style={{ opacity: pop.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp" }) }}
      >
        <SkyScene time="night" style={[styles.hero, { paddingTop: insets.top + spacing.lg }]}>
          <View>
            <Animated.View style={{ transform: [{ scale: pop }] }}>
              <GameBadge icon={quest.icon} size={172} />
            </Animated.View>
            <ConfettiBurst delay={260} />
          </View>
          <Text style={styles.title} accessibilityRole="header">{view.title}</Text>
          <Text style={styles.heroName}>{quest.title}</Text>
          <View style={styles.reward}>
            <Art name="bolt" size={52} />
            <CountUpText value={outcome.xpGained} prefix="+" suffix=" XP" style={styles.rewardValue} />
          </View>
        </SkyScene>

        <View style={styles.body}>
          <View style={styles.card}>
            <LevelRing level={level.level} progress={level.progress} size={64} />
            <View style={styles.levelWords}>
              <Text style={styles.levelLabel}>
                {outcome.leveledUp ? `Level up! You reached level ${outcome.levelAfter}` : `Level ${level.level}`}
              </Text>
              <XPBar progress={level.progress} fill={palette.sun} />
              <Text style={styles.levelXp}>{level.xpIntoLevel} / {level.xpForLevel} XP</Text>
            </View>
          </View>

          <View style={styles.card}>
            <Art name="flame" size={64} />
            <View style={styles.levelWords}>
              <Text style={styles.levelLabel}>{outcome.streak}-day streak</Text>
              <Text style={styles.note}>
                {outcome.alreadyAwarded
                  ? "You already completed this quest today, so no extra XP. Come back tomorrow!"
                  : outcome.streakIncreased
                    ? "One day longer than yesterday."
                    : "You already moved today, so your streak stays the same. Keep it up tomorrow!"}
              </Text>
            </View>
          </View>

          <Text style={styles.shareHint}>Share your win</Text>
          <ShareCard
            questTitle={quest.title}
            xpGained={outcome.xpGained}
            level={level.level}
            streak={outcome.streak}
          />
        </View>
      </Animated.ScrollView>

      <View style={styles.footer}>
        <Button label="Done" icon="home" onPress={() => router.replace("/(tabs)")} />
        <Button label="Share" icon="share-social-outline" variant="secondary" onPress={onShare} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1 },
  screen: { paddingHorizontal: 0 },
  /* Content-sized, top-aligned, with the actions pinned to the bottom. */
  compactScroll: { flex: 1 },
  compact: { flexGrow: 1, paddingTop: spacing.xl, gap: spacing.lg },
  resultCard: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.lg, ...shadows.card },
  crestRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  crestText: { flex: 1, gap: 2 },
  resultTitle: { ...type.title },
  questName: { ...type.body },
  reason: { ...type.body },
  progressBlock: { gap: spacing.xs },
  progressLabel: { ...type.mono },
  xpRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    borderTopWidth: 1.5,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  xpLabel: { ...type.heading },
  /* Stated, not hidden. A zero the player cannot find reads as a screen that is
     still loading the number. */
  xpZero: { ...type.number, fontSize: 22, color: colors.textDim },
  /* Outside the scroller, so it is simply the last child of the screen. */
  compactActions: { paddingVertical: spacing.md, gap: spacing.sm },
  content: { paddingBottom: spacing.lg },
  hero: {
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    borderBottomLeftRadius: radius.xl + 6,
    borderBottomRightRadius: radius.xl + 6,
  },
  title: { ...type.display, fontSize: 40, lineHeight: 44, letterSpacing: -1.2, color: colors.onNight, textAlign: "center" },
  heroName: { ...type.body, fontSize: 17, color: colors.onNightDim, textAlign: "center" },
  reward: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.md,
    backgroundColor: palette.nightLift,
    borderRadius: radius.lg,
    paddingLeft: spacing.md,
    paddingRight: spacing.xl,
    paddingVertical: spacing.xs,
  },
  rewardValue: { ...type.number, fontSize: 36, lineHeight: 44, color: palette.sun },
  body: { padding: spacing.lg, gap: spacing.md },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    ...shadows.card,
  },
  levelWords: { flex: 1, gap: 6 },
  levelLabel: { ...type.heading },
  levelXp: { ...type.mono },
  note: { ...type.caption },
  shareHint: { ...type.title, marginTop: spacing.md },
  footer: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
});
