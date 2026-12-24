import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { CompletedSummary } from "@/components/CompletedSummary";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { IconTile } from "@/components/IconTile";
import { NavRow } from "@/components/NavRow";
import { PageFoot } from "@/components/PageFoot";
import { PageHero } from "@/components/PageHero";
import { Screen } from "@/components/Screen";
import { XPBar } from "@/components/XPBar";
import { colors, ink, palette, radius, shadows, spacing, type } from "@/theme";
import { useGameStore, useStreak } from "@/store/useGameStore";
import { getClubById } from "@/data/clubs";
import { zoneStatus } from "@/lib/territory";
import { buildWeeklyRecap } from "@/lib/weeklyRecap";
import { buildCollections } from "@/lib/zoneCollections";
import { buildSeasonObjectives, type ObjectiveAction } from "@/lib/seasonObjectives";
import { buildObjectivesView } from "@/lib/objectivesView";
import type { IoniconName } from "@/types";
import { tapFeedback } from "@/lib/haptics";

/**
 * Weekly goals, read from what is already saved on the phone. One goal is in
 * front; the rest are grouped. Goals pay nothing and gate nothing
 * (buildSeasonObjectives).
 */
export default function SeasonObjectivesScreen() {
  const router = useRouter();
  const history = useGameStore((s) => s.history);
  const routeTrustHistory = useGameStore((s) => s.routeTrustHistory);
  const zones = useGameStore((s) => s.zones);
  const streak = useStreak();
  const timesDefended = useGameStore((s) => s.timesDefended);
  const selectedClubId = useGameStore((s) => s.selectedClubId);
  const viewedRoutePassport = useGameStore((s) => s.viewedRoutePassport);
  const viewedRouteProof = useGameStore((s) => s.viewedRouteProof);
  const [completedExpanded, setCompletedExpanded] = useState(false);

  const overview = useMemo(() => {
    const selectedClub = getClubById(selectedClubId);
    const recap = buildWeeklyRecap({
      history,
      routeTrustHistory,
      zones,
      streak,
      clubName: selectedClub?.name ?? null,
    });
    const atRiskOrWorse = zones.filter((z) => zoneStatus(z).health !== "yours").length;
    const fortifyCount = zones.reduce((s, z) => s + (z.fortifyCount ?? 0), 0);
    const cleanRoutes = routeTrustHistory.filter((r) => r.riskFlags.length === 0).length;
    const hasStrongTrust = routeTrustHistory.some((r) => r.trustLabel === "Strong");
    const collections = buildCollections({
      savedRoutes: routeTrustHistory.length,
      cleanRoutes,
      hasStrongTrust,
      zonesCaptured: zones.length,
      atRiskOrWorse,
      timesDefended,
      fortifyCount,
      hasClub: selectedClubId != null,
      viewedPassport: viewedRoutePassport,
      viewedProof: viewedRouteProof,
    });
    return buildSeasonObjectives({
      routesThisWeek: recap.routes,
      savedRoutes: routeTrustHistory.length,
      hasStrongTrust,
      zonesOwned: zones.length,
      atRiskOrWorse,
      timesDefended,
      fortifyCount,
      hasClub: selectedClubId != null,
      streak,
      viewedPassport: viewedRoutePassport,
      viewedProof: viewedRouteProof,
      weeklyActive: recap.hasActivity,
      collectionsUnlocked: collections.unlocked,
    });
  }, [
    history,
    routeTrustHistory,
    zones,
    streak,
    timesDefended,
    selectedClubId,
    viewedRoutePassport,
    viewedRouteProof,
  ]);

  const view = useMemo(() => buildObjectivesView(overview), [overview]);

  const go = (action: ObjectiveAction) => {
    tapFeedback();
    switch (action) {
      case "move":
        router.push("/move");
        break;
      case "map":
        router.push("/territory/map");
        break;
      case "alerts":
        router.push("/territory/alerts");
        break;
      case "passport":
        router.navigate("/route/passport");
        break;
      case "review":
        router.navigate("/route/review-history");
        break;
      case "clubs":
        router.push("/clubs");
        break;
      case "recap":
        router.push("/weekly-recap");
        break;
      case "collections":
        router.navigate("/collections");
        break;
    }
  };

  return (
    <Screen edgeTop={false} edgeBottom={false} nightTop style={styles.page}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <PageHero
          title="Season goals"
          headline="Shape your season."
          detail={overview.rangeLabel}
          art="target"
        >
          <View accessible accessibilityRole="summary" accessibilityLabel={`${view.completedCount} of ${view.total} goals done. ${view.statement}`}>
            <XPBar onNight progress={view.progressPct / 100} label={view.statement} />
          </View>
        </PageHero>

        <View style={styles.body}>
          {view.showStartNudge ? (
            <FadeSlideIn delay={STAGGER_MS}>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Your season starts with a move</Text>
                <Text style={styles.cardText}>
                  Goals fill in as you capture, defend and hold places.
                </Text>
                <Button
                  label="Start Move"
                  icon="play"
                  onPress={() => {
                    tapFeedback();
                    router.push("/move");
                  }}
                  style={styles.cta}
                />
              </View>
            </FadeSlideIn>
          ) : null}

          {view.current ? (
            <FadeSlideIn delay={STAGGER_MS * 2}>
              <View style={styles.card}>
                <View style={styles.currentHead}>
                  <IconTile icon={view.current.icon as IoniconName} tint={palette.moveGold} size={64} />
                  <View style={styles.currentText}>
                    <Text style={styles.kicker}>Goal in front</Text>
                    <Text style={styles.cardTitle}>{view.current.title}</Text>
                    <Text style={styles.count}>{view.current.progressLabel}</Text>
                  </View>
                </View>
                <Text style={styles.cardText}>{view.current.description}</Text>
                {view.currentShowsCta ? (
                  <Button
                    label={view.current.ctaLabel}
                    onPress={() => go(view.current!.action)}
                    style={styles.cta}
                  />
                ) : null}
              </View>
            </FadeSlideIn>
          ) : null}

          <FadeSlideIn delay={STAGGER_MS * 3}>
            <View style={styles.group}>
              <Text style={styles.section}>All goals</Text>
              {view.categories.map((c) =>
                c.nextAction ? (
                  <NavRow
                    key={c.key}
                    icon={c.icon as IoniconName}
                    title={c.label}
                    subtitle={c.supporting}
                    trailing={c.progressLabel}
                    onPress={() => go(c.nextAction!)}
                  />
                ) : (
                  <View key={c.key} style={styles.doneRow} accessible accessibilityLabel={`${c.label}, ${c.progressLabel}. ${c.supporting}`}>
                    <IconTile icon={c.icon as IoniconName} />
                    <View style={styles.currentText}>
                      <Text style={styles.rowTitle}>{c.label}</Text>
                      <Text style={styles.cardText}>{c.supporting}</Text>
                    </View>
                    <Ionicons name="checkmark-circle" size={24} color={palette.progressGreen} />
                  </View>
                ),
              )}
            </View>
          </FadeSlideIn>

          {view.completedCount > 0 ? (
            <FadeSlideIn delay={STAGGER_MS * 4}>
              <CompletedSummary
                count={view.completedCount}
                expanded={completedExpanded}
                onToggle={() => {
                  tapFeedback();
                  setCompletedExpanded((v) => !v);
                }}
              >
                {view.completed.map((o) => (
                  <View key={o.id} style={styles.completedItem}>
                    <Ionicons name="checkmark-circle" size={20} color={ink.green} />
                    <Text style={styles.completedText}>{o.title}</Text>
                  </View>
                ))}
              </CompletedSummary>
            </FadeSlideIn>
          ) : null}

          <Text style={styles.note}>
            Goals are a guide kept on this phone. They do not change your XP or your places.
          </Text>
        </View>
        <PageFoot />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0 },
  scroll: { flexGrow: 1, gap: spacing.lg },
  body: { paddingHorizontal: spacing.lg, gap: spacing.lg },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.sm, ...shadows.float },
  currentHead: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  currentText: { flex: 1, gap: 1 },
  kicker: { ...type.kicker, color: ink.gold },
  cardTitle: { ...type.title, fontSize: 21, lineHeight: 26 },
  count: { ...type.captionStrong, fontVariant: ["tabular-nums"] },
  cardText: { ...type.caption, fontSize: 14, lineHeight: 20 },
  cta: { marginTop: spacing.sm },
  group: { gap: spacing.md },
  section: { ...type.title, fontSize: 21, lineHeight: 26 },
  doneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    minHeight: 72,
    ...shadows.card,
  },
  rowTitle: { ...type.heading, fontSize: 17 },
  completedItem: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs, paddingHorizontal: spacing.md },
  completedText: { ...type.body, color: colors.text, flex: 1 },
  note: { ...type.caption, textAlign: "center", paddingHorizontal: spacing.md },
});
