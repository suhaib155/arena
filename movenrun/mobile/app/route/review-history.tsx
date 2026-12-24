import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { EmptyState } from "@/components/EmptyState";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { GameBadge } from "@/components/GameBadge";
import { NavRow } from "@/components/NavRow";
import { PageFoot } from "@/components/PageFoot";
import { PageHero } from "@/components/PageHero";
import { ProgressRing } from "@/components/ProgressRing";
import { ScalePress } from "@/components/ScalePress";
import { Screen } from "@/components/Screen";
import { StatStrip } from "@/components/StatStrip";
import { tapFeedback } from "@/lib/haptics";
import { colors, ink, palette, radius, shadows, softTint, spacing, type } from "@/theme";
import { useGameStore } from "@/store/useGameStore";
import { formatDistance, formatDuration } from "@/lib/geo";
import { trustTone, type RouteTrustRecord, type TrustTone } from "@/lib/routeTrust";

function toneColor(tone: TrustTone): string {
  switch (tone) {
    case "strong":
      return palette.progressGreen;
    case "good":
      return palette.progressGreen;
    case "caution":
      return palette.sun;
    default:
      return palette.silverTrail;
  }
}

function toneText(tone: TrustTone): string {
  switch (tone) {
    case "strong":
      return ink.green;
    case "good":
      return ink.green;
    case "caution":
      return ink.gold;
    default:
      return colors.textDim;
  }
}

const OUTCOME_LABEL: Record<RouteTrustRecord["routeOutcome"], string> = {
  saved: "Saved",
  captured: "New place",
  defended: "Defended",
  "summary-only": "Summary",
};

function formatWhen(iso: string): string {
  const d = new Date(iso);
  return (
    d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
    ", " +
    d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
  );
}

/**
 * Route Review — local, read-only history of recent Route Trust summaries.
 * Summary records only: no raw GPS, no coordinates, no path. Nothing here
 * affects rewards, XP, capture, defend, or ownership.
 */
export default function RouteReviewHistoryScreen() {
  const router = useRouter();
  const history = useGameStore((s) => s.routeTrustHistory);

  const count = history.length;
  const avg =
    count > 0
      ? Math.round(history.reduce((sum, r) => sum + r.trustScore, 0) / count)
      : 0;
  const cleanCount = history.filter((r) => r.riskFlags.length === 0).length;
  const needsSignalCount = history.filter(
    (r) => r.trustLabel === "Needs more signal",
  ).length;

  return (
    <Screen edgeTop={false} edgeBottom={false} nightTop style={styles.page}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <PageHero
          title="Activity"
          headline="Every move has a story."
          detail={count === 0 ? "Your first saved move starts it." : undefined}
          picture={<GameBadge icon="footsteps-outline" tone="green" size={112} locked={count === 0} />}
        >
          {count > 0 ? (
            <StatStrip
              onNight
              stats={[
                { value: `${count}`, label: count === 1 ? "move" : "moves" },
                { value: `${avg}`, label: "GPS quality" },
                { value: `${cleanCount}`, label: "clean" },
                { value: `${needsSignalCount}`, label: "weak signal" },
              ]}
            />
          ) : null}
        </PageHero>

        <View style={styles.body}>
          {count === 0 ? (
            <FadeSlideIn delay={STAGGER_MS}>
              <EmptyState
                icon="footsteps-outline"
                title="No moves yet"
                message="Walk or run once and it shows up here with its distance, time and GPS quality."
                actionLabel="Start Move"
                onAction={() => {
                  tapFeedback();
                  router.push("/move");
                }}
              />
            </FadeSlideIn>
          ) : (
            history.map((rec, i) => (
              <FadeSlideIn key={rec.id} delay={STAGGER_MS * (1 + Math.min(i, 6))}>
                <MoveRow
                  rec={rec}
                  onPress={() => {
                    tapFeedback();
                    router.push({
                      pathname: "/route/proof",
                      params: {
                        score: String(rec.trustScore),
                        label: rec.trustLabel,
                        distanceMeters: String(rec.distanceMeters),
                        durationSeconds: String(rec.durationSeconds),
                        outcome: rec.routeOutcome,
                        zones: String(rec.zoneCountTouched),
                        defended: String(rec.defendedCount),
                        at: rec.createdAt,
                      },
                    });
                  }}
                />
              </FadeSlideIn>
            ))
          )}

          <FadeSlideIn delay={STAGGER_MS * 3}>
            <NavRow
              icon="shield-half-outline"
              title="Passport"
              subtitle="Your stamps and milestones"
              onPress={() => {
                tapFeedback();
                router.navigate("/route/passport");
              }}
            />
          </FadeSlideIn>

          <Text style={styles.note}>
            GPS quality shows how clear the signal was. The path itself is not saved here.
          </Text>
        </View>
        <PageFoot />
      </ScrollView>
    </Screen>
  );
}

function MoveRow({ rec, onPress }: { rec: RouteTrustRecord; onPress: () => void }) {
  const tone = trustTone(rec.trustLabel as Parameters<typeof trustTone>[0]);
  const distance = formatDistance(rec.distanceMeters);
  const duration = formatDuration(rec.durationSeconds * 1000);
  return (
    <ScalePress
      to={0.98}
      style={styles.row}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${distance} in ${duration}, ${formatWhen(rec.createdAt)}. ${OUTCOME_LABEL[rec.routeOutcome]}. GPS quality ${rec.trustScore}, ${rec.trustLabel}`}
      accessibilityHint="Opens the share card"
    >
      <ProgressRing progress={rec.trustScore / 100} size={56} stroke={6} fill={toneColor(tone)}>
        <Text style={styles.score} allowFontScaling={false}>{rec.trustScore}</Text>
      </ProgressRing>
      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <Text style={styles.distance}>{distance}</Text>
          <View style={styles.chip}>
            <Text style={styles.chipText}>{OUTCOME_LABEL[rec.routeOutcome]}</Text>
          </View>
        </View>
        <Text style={styles.meta}>{duration}, {formatWhen(rec.createdAt)}</Text>
        <Text style={[styles.trust, { color: toneText(tone) }]}>
          {rec.riskFlags.length > 0 ? rec.riskFlags.join(", ") : rec.trustLabel}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </ScalePress>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0 },
  scroll: { flexGrow: 1, gap: spacing.lg },
  body: { paddingHorizontal: spacing.lg, gap: spacing.md },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadows.card,
  },
  score: { ...type.heading, fontVariant: ["tabular-nums"] },
  rowBody: { flex: 1, gap: 1 },
  rowTop: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm },
  distance: { ...type.number, fontSize: 22, lineHeight: 28 },
  chip: { backgroundColor: softTint(palette.pulseGreen), borderRadius: radius.pill, paddingVertical: 2, paddingHorizontal: spacing.sm },
  chipText: { ...type.captionStrong, color: ink.green },
  meta: { ...type.caption, fontSize: 14 },
  trust: { ...type.captionStrong },
  note: { ...type.caption, textAlign: "center", paddingHorizontal: spacing.md, paddingTop: spacing.sm },
});
