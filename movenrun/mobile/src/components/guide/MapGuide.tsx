import { useCallback, useEffect, useState, type RefObject } from "react";
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { SkyScene } from "@/components/SkyScene";
import { tapFeedback } from "@/lib/haptics";
import { GUIDE_STEPS, type GuideGame } from "@/lib/mapGuide";
import { colors, palette, pressFade, radius, spacing, type } from "@/theme";
import { GrowGame } from "./GrowGame";
import { KeepGame } from "./KeepGame";
import { PickGame } from "./PickGame";
import { ReadGame } from "./ReadGame";
import { WalkGame } from "./WalkGame";
import type { GameProps } from "./types";

const GAMES: Record<GuideGame, (props: GameProps) => React.JSX.Element> = {
  walk: WalkGame,
  read: ReadGame,
  pick: PickGame,
  keep: KeepGame,
  grow: GrowGame,
};

/** What the words, the controls and the footer need around the picture. */
const AROUND = 430;

/**
 * The map guide, played instead of read: one small game for each idea, on the
 * same little block the welcome film uses. Any game can be skipped, and the
 * whole thing is practice (`lib/mapGuide.ts`).
 */
export function MapGuide({ heading, onClose, onStart }: {
  /** The screen reader's first stop, owned by the sheet that opens this. */
  heading: RefObject<Text | null>;
  onClose(): void;
  onStart(): void;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [step, setStep] = useState(0);
  /** The games played to the end, not the ones skipped. */
  const [won, setWon] = useState<readonly GuideGame[]>([]);
  const { game, ...words } = GUIDE_STEPS[step];
  const played = won.includes(game);
  const { title, detail } = played ? words.done : words;
  const last = step === GUIDE_STEPS.length - 1;
  const Game = GAMES[game];
  const size = Math.max(180, Math.min(width - spacing.lg * 2, height - insets.top - insets.bottom - AROUND, 380));
  const onPlayed = useCallback(() => setWon((w) => (w.includes(game) ? w : [...w, game])), [game]);

  useEffect(() => {
    if (step > 0 || played) AccessibilityInfo.announceForAccessibility(`${title}. ${detail}`);
  }, [step, played, title, detail]);

  const next = () => {
    tapFeedback();
    if (last) { onStart(); return; }
    setStep(step + 1);
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.md) }]} accessibilityViewIsModal importantForAccessibility="yes">
      <StatusBar style="light" />
      <SkyScene time="night" style={StyleSheet.absoluteFill} />
      <View style={styles.top}>
        <View style={styles.segments} accessible accessibilityLabel={`Game ${step + 1} of ${GUIDE_STEPS.length}`}>
          {GUIDE_STEPS.map((s, i) => <View key={s.game} style={[styles.segment, won.includes(s.game) ? styles.segmentDone : i === step ? styles.segmentNow : null]} />)}
        </View>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close guide" style={pressFade(styles.close)}>
          <Ionicons name="close" size={24} color={colors.onNight} />
        </Pressable>
      </View>
      <ScrollView style={styles.body} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} bounces={false}>
        <FadeSlideIn key={game} style={styles.game}>
          <View style={styles.words}>
            <Text ref={heading} accessible accessibilityRole="header" style={styles.title}>{title}</Text>
            <Text textBreakStrategy="balanced" style={styles.detail}>{detail}</Text>
          </View>
          <Game size={size} onPlayed={onPlayed} />
        </FadeSlideIn>
      </ScrollView>
      <View style={styles.footer}>
        <Button
          label={last ? "Start a real move" : played ? "Next" : "Skip this one"}
          icon={last ? "walk" : played ? "arrow-forward" : undefined}
          variant={played ? "primary" : "dark"}
          onPress={next}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.night },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingLeft: spacing.lg, paddingRight: spacing.sm },
  segments: { flex: 1, flexDirection: "row", gap: 6 },
  segment: { flex: 1, height: 9, borderRadius: radius.pill, backgroundColor: palette.nightLift },
  segmentNow: { backgroundColor: palette.progressGreen },
  segmentDone: { backgroundColor: palette.sun },
  close: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  body: { flex: 1 },
  content: { flexGrow: 1, justifyContent: "center", paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  game: { alignItems: "center", gap: spacing.lg },
  words: { alignSelf: "stretch", gap: spacing.xs },
  title: { ...type.display, fontSize: 32, lineHeight: 36, letterSpacing: -1, color: colors.onNight, textAlign: "center" },
  /* Always room for two lines, so the picture never jumps when they change. */
  detail: { ...type.body, fontSize: 16, lineHeight: 23, minHeight: 46, color: colors.onNightDim, textAlign: "center" },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
});
