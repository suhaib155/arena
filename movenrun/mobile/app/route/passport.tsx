import { useEffect, useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { IconTile } from "@/components/IconTile";
import { NavRow } from "@/components/NavRow";
import { PageFoot } from "@/components/PageFoot";
import { PageHero } from "@/components/PageHero";
import { Screen } from "@/components/Screen";
import { StatStrip } from "@/components/StatStrip";
import { XPBar } from "@/components/XPBar";
import { colors, ink, palette, radius, shadows, spacing, type } from "@/theme";
import { useGameStore } from "@/store/useGameStore";
import { computePassport, readinessTone, type ReadinessTone } from "@/lib/routePassport";
import { buildPassportStamps, type PassportStamp } from "@/lib/passportEntries";
import { tapFeedback } from "@/lib/haptics";

function toneColor(tone: ReadinessTone): { bar: string; text: string } {
  switch (tone) {
    case "strong":
      return { bar: palette.progressGreen, text: ink.green };
    case "clean":
      return { bar: palette.progressGreen, text: ink.green };
    case "building":
      return { bar: palette.sun, text: ink.gold };
    default:
      return { bar: palette.silverTrail, text: colors.textDim };
  }
}

/**
 * Route Passport — a local, on-device movement record and GPS-quality readiness
 * preview, derived from persisted route summaries. It is NOT government/legal
 * identity, blockchain finality, public/remote verification, or permanent
 * ownership — it is explicitly a local preview. This record holds no coordinates or
 * paths are shown or stored; it affects no rewards, capture, or ownership.
 */
export default function RoutePassportScreen() {
  const router = useRouter();
  const history = useGameStore((s) => s.routeTrustHistory);
  const zonesOwned = useGameStore((s) => s.zones.length);
  const timesDefended = useGameStore((s) => s.timesDefended);
  const markViewedPassport = useGameStore((s) => s.markViewedPassport);
  useEffect(() => {
    markViewedPassport();
  }, [markViewedPassport]);

  const p = useMemo(
    () => computePassport(history, { zonesOwned, timesDefended }),
    [history, zonesOwned, timesDefended],
  );
  const stamps = useMemo(() => buildPassportStamps(history), [history]);
  const tone = toneColor(readinessTone(p.readinessLabel));
  const hasRoutes = p.reviewedRouteCount > 0;

  return (
    <Screen edgeTop={false} edgeBottom={false} nightTop style={styles.page}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <PageHero
          title="Passport"
          headline="Every move leaves a stamp."
          detail={hasRoutes ? `${p.reviewedRouteCount} ${p.reviewedRouteCount === 1 ? "stamp" : "stamps"} so far` : "Your first saved move is your first stamp."}
          art="passport"
        >
          {hasRoutes ? (
            <StatStrip
              onNight
              stats={[
                { value: `${p.reviewedRouteCount}`, label: p.reviewedRouteCount === 1 ? "move" : "moves" },
                { value: `${p.averageTrustScore}`, label: "GPS quality" },
                { value: `${p.cleanRouteStreak}`, label: "clean in a row" },
              ]}
            />
          ) : null}
        </PageHero>

        <View style={styles.body}>
          <FadeSlideIn delay={STAGGER_MS}>
            <View style={styles.group}>
              <Text style={styles.section}>Stamps</Text>
              {stamps.length > 0 ? (
                stamps.map((s) => <StampRow key={s.id} stamp={s} />)
              ) : (
                <EmptyState
                  icon="footsteps-outline"
                  title="No stamps yet"
                  message="Walk or run, save it, and the stamp lands here."
                  actionLabel="Start Move"
                  onAction={() => {
                    tapFeedback();
                    router.push("/move");
                  }}
                />
              )}
            </View>
          </FadeSlideIn>

          <FadeSlideIn delay={STAGGER_MS * 2}>
            <View style={styles.card}>
              <View style={styles.readyRow}>
                <Text style={styles.cardTitle}>Signal strength</Text>
                <Text style={[styles.readyScore, { color: tone.text }]}>{p.readinessScore}/100</Text>
              </View>
              <XPBar progress={p.readinessScore / 100} fill={tone.bar} />
              <Text style={styles.readyLabel}>{p.readinessLabel}</Text>
              <Text style={styles.cardText}>{p.explanation}</Text>
              <Text style={styles.readyHint}>Local preview · not official verification</Text>
              <Text style={styles.readyExplain}>Saved summaries only; no route coordinates in this passport.</Text>
            </View>
          </FadeSlideIn>

          <FadeSlideIn delay={STAGGER_MS * 3}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Next milestones</Text>
              {p.checklist.map((item) => (
                <View key={item.label} style={styles.checkRow} accessible accessibilityLabel={`${item.label}, ${item.done ? "done" : "to do"}`}>
                  <Ionicons
                    name={item.done ? "checkmark-circle" : "ellipse-outline"}
                    size={24}
                    color={item.done ? palette.progressGreen : colors.textFaint}
                  />
                  <Text style={[styles.checkText, item.done ? styles.checkDone : null]}>{item.label}</Text>
                </View>
              ))}
            </View>
          </FadeSlideIn>

          {hasRoutes ? (
            <FadeSlideIn delay={STAGGER_MS * 4}>
              <NavRow
                icon="footsteps-outline"
                title="All your moves"
                subtitle="GPS quality for each one"
                onPress={() => {
                  tapFeedback();
                  router.navigate("/route/review-history");
                }}
              />
            </FadeSlideIn>
          ) : null}

          <Button label="Privacy Policy" variant="ghost" icon="information-circle-outline"
            onPress={() => router.push({ pathname: "/legal", params: { kind: "privacy" } })} />
        </View>
        <PageFoot />
      </ScrollView>
    </Screen>
  );
}

function StampRow({ stamp }: { stamp: PassportStamp }) {
  const meta = [stamp.durationLabel, stamp.territoryLabel]
    .filter((x): x is string => Boolean(x))
    .join(", ");
  return (
    <View
      style={styles.stamp}
      accessible
      accessibilityLabel={`${stamp.dateLabel}, ${stamp.activity}, GPS quality ${stamp.trustLabel}. ${[stamp.distanceLabel, meta].filter(Boolean).join(", ")}`}
    >
      <IconTile icon="footsteps-outline" size={56} />
      <View style={styles.stampBody}>
        <Text style={styles.stampTitle}>{stamp.distanceLabel ?? stamp.activity}</Text>
        <Text style={styles.cardText}>{meta.length > 0 ? meta : "Move recorded"}</Text>
      </View>
      <View style={styles.stampSide}>
        <Text style={styles.stampDate}>{stamp.dateLabel}</Text>
        <Text style={styles.stampTrust}>{stamp.trustLabel}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0 },
  scroll: { flexGrow: 1, gap: spacing.lg },
  body: { paddingHorizontal: spacing.lg, gap: spacing.lg },
  group: { gap: spacing.md },
  section: { ...type.title, fontSize: 21, lineHeight: 26 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, ...shadows.card },
  cardTitle: { ...type.heading },
  cardText: { ...type.caption, fontSize: 14, lineHeight: 20 },
  readyRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  readyScore: { ...type.heading, fontVariant: ["tabular-nums"] },
  readyLabel: { ...type.captionStrong, fontSize: 14, color: colors.text },
  readyHint: { ...type.caption },
  readyExplain: { ...type.caption },
  checkRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs },
  checkText: { ...type.body, flex: 1 },
  checkDone: { color: colors.text },
  stamp: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadows.card,
  },
  stampBody: { flex: 1, gap: 1 },
  stampTitle: { ...type.heading, fontSize: 17 },
  stampSide: { alignItems: "flex-end", gap: 1 },
  stampDate: { ...type.captionStrong, color: colors.text },
  stampTrust: { ...type.captionStrong, color: ink.green },
});
