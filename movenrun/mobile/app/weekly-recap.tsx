import { useMemo } from "react";
import { ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/Button";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { IconTile } from "@/components/IconTile";
import { NavRow } from "@/components/NavRow";
import { PageFoot } from "@/components/PageFoot";
import { PageHero } from "@/components/PageHero";
import { Screen } from "@/components/Screen";
import { StatStrip } from "@/components/StatStrip";
import { XPBar } from "@/components/XPBar";
import { colors, ink, palette, radius, shadows, spacing, type } from "@/theme";
import { useGameStore, useStreak } from "@/store/useGameStore";
import { getClubById } from "@/data/clubs";
import { buildWeeklyRecap, type MomentumTone } from "@/lib/weeklyRecap";
import { buildRecapView } from "@/lib/recapView";
import { tapFeedback, successFeedback } from "@/lib/haptics";

const MOMENTUM_TINT: Record<MomentumTone, string> = {
  surging: palette.progressGreen,
  climbing: palette.progressGreen,
  building: palette.sun,
  warming: palette.sun,
  resting: palette.silverTrail,
};

/**
 * Weekly Recap — a local, editorial reflection of the movement week (rolling
 * 7-day window). Leads with one dominant real metric, supporting stats, the
 * week's story, and a single next action. No fabricated previous-week
 * comparison — the model has none, so none is shown. Logic is unchanged
 * (buildWeeklyRecap); share is text-only, scalar stats, no raw GPS.
 */
export default function WeeklyRecapScreen() {
  const router = useRouter();
  const history = useGameStore((s) => s.history);
  const routeTrustHistory = useGameStore((s) => s.routeTrustHistory);
  const zones = useGameStore((s) => s.zones);
  const streak = useStreak();
  const selectedClub = getClubById(useGameStore((s) => s.selectedClubId));

  const recap = useMemo(
    () =>
      buildWeeklyRecap({
        history,
        routeTrustHistory,
        zones,
        streak,
        clubName: selectedClub?.name ?? null,
      }),
    [history, routeTrustHistory, zones, streak, selectedClub],
  );
  const view = useMemo(() => buildRecapView(recap), [recap]);

  const onShare = async () => {
    tapFeedback();
    try {
      await Share.share({ message: recap.shareText });
      successFeedback();
    } catch {
      /* user dismissed the share sheet — no-op */
    }
  };

  return (
    <Screen edgeTop={false} edgeBottom={false} nightTop="tall" style={styles.page}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <PageHero
          title="Your week"
          headline={view.hasActivity ? "Your week in motion." : "A fresh week."}
          detail={recap.rangeLabel}
          art="calendar"
        >
          {view.hasActivity && view.dominant ? (
            <View style={styles.figures}>
              <View accessible accessibilityLabel={`${view.dominant.value} ${view.dominant.label}`}>
                <Text style={styles.big} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
                  {view.dominant.value}
                </Text>
                <Text style={styles.bigLabel}>{view.dominant.label}</Text>
              </View>
              {view.supporting.length > 0 ? <StatStrip onNight stats={view.supporting} /> : null}
            </View>
          ) : null}
        </PageHero>

        <View style={styles.body}>
          {view.hasActivity && view.dominant ? (
            <>
              <FadeSlideIn delay={STAGGER_MS}>
                <View style={styles.story}>
                  <IconTile icon="trophy" tint={palette.moveGold} size={64} />
                  <View style={styles.storyText}>
                    <Text style={styles.kicker}>Best of the week</Text>
                    <Text style={styles.storyTitle}>{view.topAchievement}</Text>
                  </View>
                </View>
              </FadeSlideIn>

              <FadeSlideIn delay={STAGGER_MS * 2}>
                <View style={styles.card}>
                  <View style={styles.cardHead}>
                    <Text style={styles.cardTitle}>Momentum</Text>
                    <Text style={styles.cardValue}>{recap.momentumLabel}</Text>
                  </View>
                  <XPBar progress={recap.momentum / 100} fill={MOMENTUM_TINT[recap.momentumTone]} />
                  <Text style={styles.cardText}>
                    {recap.streak > 0 ? `${recap.streak}-day streak. ` : ""}Next: {view.nextFocus}
                  </Text>
                </View>
              </FadeSlideIn>

              <FadeSlideIn delay={STAGGER_MS * 3}>
                <View style={styles.group}>
                  <Text style={styles.section}>Your places</Text>
                  <StatStrip
                    stats={[
                      { value: `${recap.zonesCaptured}`, label: "added" },
                      { value: `${recap.totalZones}`, label: "held" },
                      { value: `${recap.atRiskZones}`, label: recap.atRiskZones === 1 ? "needs a visit" : "need a visit", tint: recap.atRiskZones > 0 ? ink.coral : undefined },
                    ]}
                  />
                </View>
              </FadeSlideIn>

              <FadeSlideIn delay={STAGGER_MS * 4}>
                <Button label="Share recap" icon="share-outline" onPress={onShare} />
              </FadeSlideIn>
            </>
          ) : (
            <FadeSlideIn delay={STAGGER_MS}>
              <View style={styles.card}>
                <Text style={styles.storyTitle}>Your week hasn't started moving</Text>
                <Text style={styles.cardText}>
                  Save a move and your recap builds itself: distance, places and momentum, all from real movement.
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
          )}

          <FadeSlideIn delay={STAGGER_MS * 5}>
            <NavRow
              icon="disc-outline"
              title="Season goals"
              subtitle="What to aim for this week"
              onPress={() => {
                tapFeedback();
                router.push("/season-objectives");
              }}
            />
          </FadeSlideIn>

          <Text style={styles.note}>
            A look back at the last seven days, kept on this phone. It does not change your XP or your places.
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
  figures: { gap: spacing.lg },
  big: { ...type.number, fontSize: 64, lineHeight: 72, letterSpacing: -2, color: palette.sun },
  bigLabel: { ...type.body, color: colors.onNightDim },
  story: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    ...shadows.float,
  },
  storyText: { flex: 1, gap: 2 },
  kicker: { ...type.kicker, color: ink.gold },
  storyTitle: { ...type.title, fontSize: 21, lineHeight: 26 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, ...shadows.card },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm },
  cardTitle: { ...type.heading },
  cardValue: { ...type.captionStrong, fontSize: 14 },
  cardText: { ...type.caption, fontSize: 14, lineHeight: 20 },
  cta: { marginTop: spacing.sm },
  group: { gap: spacing.md },
  section: { ...type.title, fontSize: 21, lineHeight: 26 },
  note: { ...type.caption, textAlign: "center", paddingHorizontal: spacing.md },
});
