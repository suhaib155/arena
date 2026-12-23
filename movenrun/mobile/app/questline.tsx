import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Art } from "@/components/Art";
import { Button } from "@/components/Button";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { PageHero } from "@/components/PageHero";
import { Screen } from "@/components/Screen";
import { XPBar } from "@/components/XPBar";
import { avatar, colors, ink, palette, radius, shadows, spacing, type } from "@/theme";
import { useGameStore } from "@/store/useGameStore";
import {
  buildQuestline,
  type QuestlineAction,
  type QuestlineStep,
} from "@/lib/onboardingQuestline";
import { artForIcon } from "@/lib/art";
import { tapFeedback } from "@/lib/haptics";

/** Resolve a step action to a concrete navigation, using current local state. */
function useStepNav() {
  const router = useRouter();
  const zones = useGameStore((s) => s.zones);
  const history = useGameStore((s) => s.routeTrustHistory);
  return (action: QuestlineAction) => {
    tapFeedback();
    switch (action) {
      case "move":
        router.push("/move");
        return;
      case "zone":
        if (zones[0]) router.push({ pathname: "/zone/[id]", params: { id: zones[0].id } });
        else router.push("/move");
        return;
      case "clubs":
        router.push("/clubs");
        return;
      case "review":
        router.push("/route/review-history");
        return;
      case "passport":
        router.push("/route/passport");
        return;
      case "proof": {
        const rec = history[0];
        if (rec) {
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
        } else {
          router.push("/route/review-history");
        }
        return;
      }
    }
  };
}

export default function QuestlineScreen() {
  const nav = useStepNav();

  const hasHistory = useGameStore((s) => s.history.length > 0);
  const savedRoutes = useGameStore((s) => s.routeTrustHistory.length);
  const zonesOwned = useGameStore((s) => s.zones.length);
  const timesDefended = useGameStore((s) => s.timesDefended);
  const hasClub = useGameStore((s) => s.selectedClubId != null);
  const hasTrust = useGameStore((s) => s.lastTrustScore != null);
  const viewedPassport = useGameStore((s) => s.viewedRoutePassport);
  const viewedProof = useGameStore((s) => s.viewedRouteProof);

  const q = buildQuestline({
    hasHistory,
    savedRoutes,
    zonesOwned,
    timesDefended,
    hasClub,
    hasTrust,
    viewedPassport,
    viewedProof,
  });

  return (
    <Screen edgeTop={false} nightTop style={styles.page}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <PageHero
          title="Quest path"
          headline={q.allComplete ? "You walked the whole path." : "One step at a time."}
          detail={q.allComplete ? "Run again to keep your places strong." : `${q.total} first steps. Each one opens the next.`}
          art="flag"
        >
          <XPBar
            onNight
            progress={q.completedCount / q.total}
            label={`${q.completedCount} of ${q.total} steps done`}
          />
        </PageHero>

        <View style={styles.path}>
          {q.steps.map((step, i) => (
            <FadeSlideIn key={step.id} delay={STAGGER_MS * (1 + Math.min(i, 6))}>
              <PathStep
                step={step}
                offset={SWAY[i % SWAY.length]}
                last={i === q.steps.length - 1}
                onPress={() => nav(step.action)}
              />
            </FadeSlideIn>
          ))}
        </View>

        <Text style={styles.note}>
          The quest path is kept on this phone. It shows you around and does not change your XP or places.
        </Text>
      </ScrollView>
    </Screen>
  );
}

/** How far each stone sits from the left edge, so the path winds. */
const SWAY = [0, 26, 40, 26, 0, 14, 34, 14] as const;
const STONE = 76;

function PathStep({ step, offset, last, onPress }: {
  step: QuestlineStep;
  offset: number;
  last: boolean;
  onPress: () => void;
}) {
  const done = step.status === "complete";
  const ready = step.status === "ready";
  const art = artForIcon(step.icon) ?? "flag";
  const copy = (
    <>
      <Text style={[styles.stepTitle, step.status === "locked" ? { color: colors.textDim } : null]}>{step.title}</Text>
      <Text style={styles.stepText}>{done ? step.progressText : step.description}</Text>
    </>
  );
  return (
    <View style={[styles.step, { paddingLeft: offset }]}>
      <View style={styles.rail}>
        <View style={[styles.stone, done ? styles.stoneDone : ready ? styles.stoneReady : styles.stoneLocked]}>
          <Art name={step.status === "locked" ? "lock" : art} size={ready ? 58 : 50} style={step.status === "locked" ? styles.dim : undefined} />
          {done ? (
            <View style={styles.tick}>
              <Ionicons name="checkmark" size={15} color={colors.onAction} />
            </View>
          ) : null}
        </View>
        {last ? null : (
          <View style={styles.dots}>
            {[0, 1, 2].map((dot) => (
              <View key={dot} style={[styles.dot, done ? { backgroundColor: palette.progressGreen } : null]} />
            ))}
          </View>
        )}
      </View>
      {ready ? (
        <View style={styles.card}>
          <Text style={styles.next}>Next step</Text>
          {copy}
          <Button label={step.ctaLabel} onPress={onPress} style={styles.cta} />
        </View>
      ) : (
        <View
          style={styles.copy}
          accessible
          accessibilityLabel={`${step.title}. ${done ? `Done. ${step.progressText}` : "Locked. Finish the step before it."}`}
        >
          {copy}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0 },
  scroll: { paddingBottom: 48, gap: spacing.xl },
  path: { paddingHorizontal: spacing.lg },
  step: { flexDirection: "row", gap: spacing.md, minHeight: STONE + 40 },
  rail: { width: STONE, alignItems: "center" },
  stone: {
    ...avatar(STONE),
    borderBottomWidth: 6,
  },
  stoneDone: { backgroundColor: palette.progressGreen, borderColor: colors.actionEdge },
  stoneReady: { backgroundColor: palette.sun, borderColor: ink.gold },
  stoneLocked: { backgroundColor: colors.surfaceAlt, borderColor: colors.edge },
  dim: { opacity: 0.55 },
  tick: {
    position: "absolute",
    right: -2,
    bottom: -4,
    ...avatar(26),
    backgroundColor: palette.voltMint,
    borderWidth: 2,
    borderColor: colors.bg,
  },
  dots: { flex: 1, minHeight: 36, alignItems: "center", justifyContent: "space-evenly", paddingVertical: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.edge },
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 2,
    marginBottom: spacing.lg,
    ...shadows.float,
  },
  next: { ...type.kicker, color: ink.gold },
  copy: { flex: 1, minHeight: STONE, justifyContent: "center", gap: 2 },
  stepTitle: { ...type.heading },
  stepText: { ...type.caption, fontSize: 14, lineHeight: 19 },
  cta: { marginTop: spacing.md },
  note: { ...type.caption, textAlign: "center", paddingHorizontal: spacing.xl },
});
