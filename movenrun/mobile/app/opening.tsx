/**
 * The canonical MovenRun introduction — one route, one implementation.
 *
 * This replaces the old cinematic panel screen AND the separate three-slide
 * onboarding pager. The pager advanced by calling `ScrollView.scrollTo()` and
 * then *learning* its index from `onMomentumScrollEnd`, which meant the logical
 * step trailed the visible page whenever a fling was cancelled or animation was
 * reduced — the "Next does nothing" bug that pushed users onto Skip.
 *
 * Here the step is plain React state, changed synchronously by the pure
 * functions in `lib/introFlow.ts`. There is no scroll view, no momentum
 * handler, no layout-width division. The fade between steps is decorative only:
 * it runs after the state has already changed and cannot advance anything.
 *
 * The first step is a demo the player closes by holding a button. It is a
 * drawing, labelled as a demo, and earns nothing.
 *
 * Nothing on this screen touches permissions, the backend, or a wallet.
 */
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { Art } from "@/components/Art";
import { ChoiceChip } from "@/components/ChoiceChip";
import { DemoLoop } from "@/components/DemoLoop";
import { Land } from "@/components/Land";
import { NightStatusBar } from "@/components/NightStatusBar";
import { SkyScene } from "@/components/SkyScene";
import { colors, palette, pressFade, radius, spacing, type } from "@/theme";
import { useGameStore } from "@/store/useGameStore";
import { tapFeedback, successFeedback } from "@/lib/haptics";
import { MOVE_STYLES, type MoveStyle } from "@/lib/moveStyle";
import { useMoveStyle } from "@/hooks/useMoveStyle";
import { createTapGuard } from "@/lib/tapGuard";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import {
  canGoBack as canStepBack,
  DEMO_CLOSED,
  FIRST_INTRO_STEP,
  INTRO_STEPS,
  INTRO_STEP_COUNT,
  introPositionLabel,
  introStepAnnouncement,
  isLastIntroStep,
  nextIntroStep,
  previousIntroStep,
  resolveIntroExit,
  toIntroSource,
  type IntroExit,
  type IntroStep,
} from "@/lib/introFlow";

const STYLE_ART = { walk: "shoe", run: "bolt", both: "route" } as const satisfies Record<MoveStyle, string>;

export default function IntroScreen() {
  const router = useRouter();
  /* Explicit intent, not navigation history: startup opens the intro in
     first-run mode, Profile opens it as a replay. `canGoBack()` would have
     conflated the two whenever the stack happened to be non-empty. */
  const params = useLocalSearchParams<{ source?: string }>();
  const source = toIntroSource(params.source);
  const completeIntro = useGameStore((s) => s.completeIntro);
  const [step, setStep] = useState<IntroStep>(FIRST_INTRO_STEP);
  const [demoClosed, setDemoClosed] = useState(false);
  const [moveStyle, chooseMoveStyle] = useMoveStyle();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();

  /* One exit per play: a double tap on the final CTA (or Skip) collapses into
     a single completion and a single navigation. This lives in state, not in
     the press animation. */
  const exitGuard = useRef(createTapGuard(1200)).current;

  // Announce every step change so a screen-reader user is told where they are.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(introStepAnnouncement(step));
  }, [step]);

  const isDemo = step === FIRST_INTRO_STEP;
  const content = isDemo && demoClosed ? { ...INTRO_STEPS[step], ...DEMO_CLOSED } : INTRO_STEPS[step];
  const isLast = isLastIntroStep(step);

  /* One exit per play, whichever control triggered it. The guard is what makes
     a double tap produce exactly one completion and one navigation. */
  const exit = (action: "skip" | "finish") => {
    if (!exitGuard.tryAcquire()) return;
    const resolved: IntroExit = resolveIntroExit(source, action);
    if (resolved === "return") {
      // Replay: persisted first-run state is not touched at all.
      tapFeedback();
      if (router.canGoBack()) router.back();
      else router.replace("/(tabs)");
      return;
    }
    successFeedback();
    // Idempotent for an already-ready user; authoritative for a first run.
    completeIntro();
    router.replace(resolved === "complete-move" ? "/move" : "/(tabs)");
  };

  // Skip means "let me into the app" — it must not start a movement session.
  const skip = () => exit("skip");

  // Next updates logical state synchronously — no scroll, no momentum, no
  // animation callback is involved in the transition.
  const goNext = () => {
    if (isLast) {
      // The final CTA is labelled "Start my first move", so it does that.
      exit("finish");
      return;
    }
    tapFeedback();
    setStep((s) => nextIntroStep(s));
  };

  const goBack = () => {
    tapFeedback();
    setStep((s) => previousIntroStep(s));
  };

  return (
    <Screen edgeTop={false} style={styles.screen}>
      <NightStatusBar />
      <SkyScene time="night" style={StyleSheet.absoluteFill} />
      <View style={[styles.top, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.segments} accessible accessibilityLabel={`Step ${introPositionLabel(step)}`}>
          {Array.from({ length: INTRO_STEP_COUNT }, (_, i) => (
            <View key={i} style={[styles.segment, i <= step ? styles.segmentOn : null]} />
          ))}
        </View>
        <Pressable
          hitSlop={12}
          onPress={skip}
          accessibilityRole="button"
          accessibilityLabel="Skip the introduction"
          style={pressFade(styles.skipBtn)}
        >
          <Text style={styles.skip}>Skip</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Keyed on the step so the decorative fade replays; the fade runs
            AFTER state has changed and never drives it. Reduced motion swaps
            it for a plain view. */}
        <StepBody key={reducedMotion ? `static-${step}` : `motion-${step}`} animated={!reducedMotion}>
          {isLast ? <Land level={1} size={260} style={styles.land} /> : null}
          <View style={isDemo ? styles.demoWords : null}>
            <Text style={styles.title} accessibilityRole="header">{content.title}</Text>
            <Text style={styles.text}>{content.body}</Text>
          </View>
          {step === 1 ? (
            <View style={styles.styles} accessibilityRole="radiogroup">
              {MOVE_STYLES.map((option) => (
                <ChoiceChip
                  key={option.id}
                  label={option.label}
                  selected={moveStyle === option.id}
                  onPress={() => { tapFeedback(); chooseMoveStyle(option.id); }}
                  leading={<Art name={STYLE_ART[option.id]} size={84} />}
                />
              ))}
            </View>
          ) : null}
          {isDemo ? <DemoLoop closed={demoClosed} onClosed={() => setDemoClosed(true)} /> : null}
        </StepBody>
      </ScrollView>

      <View style={styles.footer}>
        {/* The demo's own button stands here until its loop is closed. */}
        {!isDemo || demoClosed ? (
          <Button
            label={content.ctaLabel}
            icon={isLast ? "walk" : "arrow-forward"}
            onPress={goNext}
          />
        ) : null}
        {canStepBack(step) ? (
          <Button label="Back" variant="dark" icon="arrow-back" onPress={goBack} />
        ) : null}
      </View>
    </Screen>
  );
}

/** Decorative wrapper: fade-in when motion is allowed, plain view otherwise. */
function StepBody({ animated, children }: { animated: boolean; children: React.ReactNode }) {
  if (!animated) return <View style={styles.step}>{children}</View>;
  return (
    <FadeSlideIn>
      <View style={styles.step}>{children}</View>
    </FadeSlideIn>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0, backgroundColor: palette.night },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.lg, paddingHorizontal: spacing.lg },
  segments: { flex: 1, flexDirection: "row", gap: 6 },
  segment: { flex: 1, height: 8, borderRadius: radius.pill, backgroundColor: palette.nightLift },
  segmentOn: { backgroundColor: palette.progressGreen },
  // ~44x44 minimum touch target for the text-only Skip control.
  skipBtn: { minWidth: 44, minHeight: 44, alignItems: "flex-end", justifyContent: "center" },
  skip: { ...type.heading, fontSize: 17, color: colors.onNight },

  body: { flex: 1 },
  bodyContent: { flexGrow: 1, justifyContent: "center", paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  step: { alignItems: "center", gap: spacing.xl },
  styles: { flexDirection: "row", alignSelf: "stretch", gap: spacing.sm },
  land: { marginBottom: -spacing.lg },
  demoWords: { minHeight: 96, marginBottom: -spacing.lg },
  title: { ...type.display, fontSize: 34, lineHeight: 38, letterSpacing: -1.1, color: colors.onNight, textAlign: "center" },
  text: { ...type.body, fontSize: 16.5, lineHeight: 24, color: colors.onNightDim, textAlign: "center", marginTop: spacing.sm },

  footer: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.sm },
});
