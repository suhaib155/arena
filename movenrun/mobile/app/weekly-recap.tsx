import { useMemo } from "react";
import { ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Button } from "@/components/Button";
import { Emblem } from "@/components/Emblem";
import { StorySlides } from "@/components/StorySlides";
import { DisplayHeading } from "@/components/DisplayHeading";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { ScalePress } from "@/components/ScalePress";
import { avatar, colors, iconTile, ink, palette, radius, shadows, spacing, tints, type } from "@/theme";
import { useGameStore } from "@/store/useGameStore";
import { getClubById } from "@/data/clubs";
import { buildWeeklyRecap } from "@/lib/weeklyRecap";
import { buildRecapView } from "@/lib/recapView";
import { tapFeedback, successFeedback } from "@/lib/haptics";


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
  const streak = useGameStore((s) => s.streak);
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
    <Screen>
      <ScreenHeader title="Weekly Recap" />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <FadeSlideIn>
          <DisplayHeading eyebrow={`${recap.weekLabel} · ${recap.rangeLabel}`} title="Your week" accent="in motion." accentTone="blue" />
        </FadeSlideIn>

        {view.hasActivity && view.dominant ? (
          <>
            <FadeSlideIn delay={STAGGER_MS}>
              <StorySlides
                slides={[
                  {
                    key: "dominant",
                    kicker: "This week",
                    big: view.dominant.value,
                    caption: [view.dominant.label, ...view.supporting.map((s) => `${s.value} ${s.label}`)].join(" · "),
                    icon: "pulse-outline",
                    bg: ink.blue,
                    blob: palette.deedViolet,
                  },
                  {
                    key: "highlight",
                    kicker: "Highlight",
                    big: view.topAchievement,
                    icon: "sparkles-outline",
                    bg: ink.violet,
                    blob: palette.baseBlue,
                  },
                  {
                    key: "ground",
                    kicker: "Your ground",
                    big: `${recap.totalZones}`,
                    caption: `${recap.zonesCaptured} new · ${recap.atRiskZones} to rerun`,
                    icon: "map-outline",
                    bg: ink.green,
                    blob: palette.voltMint,
                  },
                  {
                    key: "streak",
                    kicker: "Streak",
                    big: `${recap.streak}`,
                    caption: `Day streak · ${recap.momentumLabel}`,
                    icon: "flame-outline",
                    bg: ink.coral,
                    blob: palette.moveGold,
                  },
                ]}
              />
            </FadeSlideIn>

            <FadeSlideIn delay={STAGGER_MS * 2}>
              <View style={styles.focusCard}>
                {recap.clubName ? (
                  <View style={styles.clubPill}>
                    <Emblem size={16} color={tints.green} coreColor={palette.pulseGreen} />
                    <Text style={styles.clubPillText} numberOfLines={1}>
                      {recap.clubName}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.focusRow}>
                  <Ionicons name="trail-sign-outline" size={16} color={colors.primary} />
                  <Text style={styles.focusText}>Next · {view.nextFocus}</Text>
                </View>
              </View>
            </FadeSlideIn>

            <FadeSlideIn delay={STAGGER_MS * 3}>
              <Button label="Share recap" icon="share-outline" onPress={onShare} />
            </FadeSlideIn>
          </>
        ) : (
          /* Confident editorial empty state */
          <FadeSlideIn delay={STAGGER_MS}>
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <Ionicons name="pulse-outline" size={28} color={colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>Your week hasn't started moving</Text>
              <Text style={styles.emptyText}>
                Your first route starts this week's story.
              </Text>
              <Button
                label="Start Move"
                icon="play"
                onPress={() => {
                  tapFeedback();
                  router.push("/move");
                }}
                style={styles.emptyBtn}
              />
            </View>
          </FadeSlideIn>
        )}

        {/* Season objectives link (kept for both states) */}
        <FadeSlideIn delay={STAGGER_MS * 7}>
          <ScalePress
            to={0.98}
            style={styles.objectivesCta}
            onPress={() => {
              tapFeedback();
              router.push("/season-objectives");
            }}
            accessibilityRole="button"
            accessibilityLabel="Season Objectives. Local goals for your territory week"
          >
            <View style={styles.objectivesCtaIcon}>
              <Ionicons name="ribbon-outline" size={18} color={colors.primary} />
            </View>
            <View style={styles.objectivesCtaBody}>
              <Text style={styles.objectivesCtaName}>Season Objectives</Text>
              <Text style={styles.objectivesCtaNote}>Local goals for your territory week</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
          </ScalePress>
        </FadeSlideIn>

      </ScrollView>
    </Screen>
  );
}


const styles = StyleSheet.create({
  content: { paddingBottom: 48, gap: spacing.lg },






  focusCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.card,
  },
  clubPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.pill,
    paddingVertical: 5,
    paddingHorizontal: spacing.md,
    flexShrink: 1,
  },
  clubPillText: { ...type.caption, fontSize: 12, fontWeight: "700", color: colors.text, flexShrink: 1 },
  focusRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  focusText: { ...type.caption, fontSize: 13, color: colors.text, flex: 1 },

  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.sm,
    ...shadows.card,
  },
  emptyIcon: { ...avatar(56), backgroundColor: colors.primaryDim, marginBottom: spacing.xs },
  emptyTitle: { ...type.heading, fontSize: 16.5, textAlign: "center" },
  emptyText: { ...type.body, fontSize: 13.5, lineHeight: 19, textAlign: "center" },
  emptyBtn: { alignSelf: "stretch", marginTop: spacing.sm },

  objectivesCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadows.card,
  },
  objectivesCtaIcon: { ...iconTile(34), backgroundColor: colors.primaryDim },
  objectivesCtaBody: { flex: 1, gap: 2 },
  objectivesCtaName: { ...type.heading, fontSize: 15 },
  objectivesCtaNote: { ...type.caption, fontSize: 11.5, color: colors.textFaint },

});
