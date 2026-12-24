import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Art } from "@/components/Art";
import { Button } from "@/components/Button";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { PageFoot } from "@/components/PageFoot";
import { PageHero } from "@/components/PageHero";
import { RowGroup } from "@/components/RowGroup";
import { Screen } from "@/components/Screen";
import { SectionHeader } from "@/components/SectionHeader";
import { SkyScene } from "@/components/SkyScene";
import { XPBar } from "@/components/XPBar";
import { avatar, colors, iconTile, ink, palette, radius, shadows, spacing, type } from "@/theme";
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

  const next = q.currentStep;
  const done = q.steps.filter((step) => step.status === "complete");
  const ahead = q.steps.filter((step) => step.status !== "complete" && step !== next);

  return (
    <Screen edgeTop={false} edgeBottom={false} nightTop style={styles.page}>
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

        {next ? (
          <View style={styles.section}>
            <FadeSlideIn delay={STAGGER_MS}><NextStep step={next} number={q.steps.indexOf(next) + 1} onPress={() => nav(next.action)} /></FadeSlideIn>
          </View>
        ) : null}

        {ahead.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader title="Coming up" />
            <RowGroup>{ahead.map((step) => <StepRow key={step.id} step={step} />)}</RowGroup>
          </View>
        ) : null}

        {done.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader title="Done" />
            <RowGroup>{done.map((step) => <StepRow key={step.id} step={step} />)}</RowGroup>
          </View>
        ) : null}

        <Text style={styles.note}>
          The quest path is kept on this phone. It shows you around and does not change your XP or places.
        </Text>
        <PageFoot />
      </ScrollView>
    </Screen>
  );
}

/** The one step to do now: a wide scene, what it is, and the way there. */
function NextStep({ step, number, onPress }: { step: QuestlineStep; number: number; onPress: () => void }) {
  return (
    <View style={styles.next}>
      <SkyScene style={styles.scene}>
        <Art name={artForIcon(step.icon) ?? "flag"} size={168} style={styles.sceneArt} />
      </SkyScene>
      <View style={styles.nextBody}>
        <Text style={styles.nextLabel}>Next step, number {number}</Text>
        <Text style={styles.nextTitle}>{step.title}</Text>
        <Text style={styles.nextText}>{step.description}</Text>
        <Button label={step.ctaLabel} onPress={onPress} style={styles.cta} />
      </View>
    </View>
  );
}

/** A step that is finished, or that waits for the one before it. */
function StepRow({ step }: { step: QuestlineStep }) {
  const done = step.status === "complete";
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${step.title}. ${done ? `Done. ${step.progressText}` : "Locked. Finish the step before it."}`}
    >
      <View style={[styles.tile, done ? styles.tileDone : null]}>
        <Art name={artForIcon(step.icon) ?? "flag"} size={42} style={done ? undefined : styles.dim} />
      </View>
      <View style={styles.rowWords}>
        <Text style={[styles.rowTitle, done ? null : { color: colors.textDim }]}>{step.title}</Text>
        <Text style={styles.rowText}>{done ? step.progressText : step.description}</Text>
      </View>
      <View style={[styles.mark, done ? styles.markDone : null]}>
        <Ionicons name={done ? "checkmark" : "lock-closed"} size={done ? 18 : 15} color={done ? colors.onAction : colors.textFaint} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0 },
  scroll: { flexGrow: 1, gap: spacing.xl },
  section: { paddingHorizontal: spacing.lg, gap: spacing.md },
  next: { backgroundColor: colors.surface, borderRadius: radius.xl, overflow: "hidden", ...shadows.float },
  scene: { height: 176, alignItems: "center", justifyContent: "flex-end" },
  sceneArt: { marginBottom: -6 },
  nextBody: { padding: spacing.lg, gap: spacing.xs },
  nextLabel: { ...type.kicker, color: ink.gold },
  nextTitle: { ...type.title },
  nextText: { ...type.body },
  cta: { marginTop: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, minHeight: 80 },
  tile: { ...iconTile(56), alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceAlt },
  tileDone: { backgroundColor: palette.mint },
  dim: { opacity: 0.45 },
  rowWords: { flex: 1, gap: 1 },
  rowTitle: { ...type.heading, fontSize: 17 },
  rowText: { ...type.caption, fontSize: 14, lineHeight: 19 },
  mark: { ...avatar(32), backgroundColor: colors.surfaceAlt },
  markDone: { backgroundColor: palette.progressGreen },
  note: { ...type.caption, textAlign: "center", paddingHorizontal: spacing.xl },
});
