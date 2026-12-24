import { useCallback, useEffect, useRef } from "react";
import { Alert, AppState, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Art } from "@/components/Art";
import { Button } from "@/components/Button";
import { NightStatusBar } from "@/components/NightStatusBar";
import { ProgressRing } from "@/components/ProgressRing";
import { Screen } from "@/components/Screen";
import { ScreenHeader } from "@/components/ScreenHeader";
import { SkyScene } from "@/components/SkyScene";
import { colors, palette, spacing, type } from "@/theme";
import { artForIcon } from "@/lib/art";
import { questService } from "@/services/questService";
import { successFeedback, tapFeedback } from "@/lib/haptics";
import { useGameStore } from "@/store/useGameStore";

function mmss(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function ActiveQuestScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const quest = questService.getQuestById(id ?? "");
  const duration = quest?.durationSeconds ?? 0;

  const hydrated = useGameStore((s) => s._hydrated);
  const storedAttempt = useGameStore((s) => s.questAttempt);
  const attempt = storedAttempt?.questId === quest?.id ? storedAttempt : null;
  const remaining = Math.max(0, Math.ceil(duration - (attempt?.activeMs ?? 0) / 1000));
  const paused = attempt?.status === "paused";
  const lastTickRef = useRef<number | null>(null);
  // Guard so the tick and the "Finish" button can't both navigate.
  const finishedRef = useRef(false);

  const flushElapsed = useCallback(() => {
    const current = useGameStore.getState().questAttempt;
    const now = performance.now();
    if (lastTickRef.current !== null && current && current.questId === quest?.id && current.status === "active") {
      useGameStore.getState().advanceQuest(current.id, now - lastTickRef.current);
    }
    lastTickRef.current = now;
  }, [quest?.id]);

  const finish = useCallback(() => {
    const current = useGameStore.getState().questAttempt;
    if (finishedRef.current || !quest || !current || current.questId !== quest.id) return;
    finishedRef.current = true;
    flushElapsed();
    const outcome = useGameStore.getState().finishQuest(current.id);
    if (outcome?.completionSatisfied && !outcome.alreadyAwarded) successFeedback();
    router.replace({ pathname: "/result", params: { id: quest.id, attemptId: current.id } });
  }, [quest, router, flushElapsed]);

  useEffect(() => {
    if (hydrated && quest) useGameStore.getState().startQuest(quest.id);
  }, [hydrated, quest?.id]);

  useEffect(() => {
    if (!attempt || attempt.status !== "active" || finishedRef.current) return;
    if (AppState.currentState !== "active") {
      useGameStore.getState().pauseQuest(attempt.id);
      return;
    }
    lastTickRef.current = performance.now();
    const interval = setInterval(() => {
      flushElapsed();
      if ((useGameStore.getState().questAttempt?.activeMs ?? 0) >= duration * 1000) finish();
    }, 1000);
    return () => {
      clearInterval(interval);
      lastTickRef.current = null;
    };
  }, [attempt?.id, attempt?.status, duration, finish, flushElapsed]);

  useEffect(() => {
    const pause = () => {
      flushElapsed();
      const current = useGameStore.getState().questAttempt;
      if (current && current.questId === quest?.id) useGameStore.getState().pauseQuest(current.id);
      lastTickRef.current = null;
    };
    const listener = AppState.addEventListener("change", (state) => { if (state !== "active") pause(); });
    return () => { listener.remove(); pause(); };
  }, [quest?.id, flushElapsed]);

  const quit = useCallback(() => {
    Alert.alert("Leave this warmup?", "You won't earn XP if you leave now.", [
      { text: "Keep going", style: "cancel" },
      {
        text: "Leave",
        style: "destructive",
        onPress: () => {
          finishedRef.current = true;
          flushElapsed();
          const current = useGameStore.getState().questAttempt;
          if (current && current.questId === quest?.id) useGameStore.getState().finishQuest(current.id);
          router.back();
        },
      },
    ]);
  }, [router, quest?.id, flushElapsed]);

  if (!quest) {
    return (
      <Screen>
        <ScreenHeader title="Warmup" />
        <View style={styles.center}>
          <Text style={styles.missing}>That warmup isn't here.</Text>
          <Button label="Go back" variant="secondary" onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  const progress = duration > 0 ? 1 - remaining / duration : 0;

  return (
    <SkyScene time="night" style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.md }]}>
      <NightStatusBar />
      <ScreenHeader
        title={quest.title}
        onNight
        action="dismiss"
        onAction={quit}
        actionLabel="End this warmup"
      />

      <View style={styles.center}>
        <ProgressRing
          progress={progress}
          size={RING}
          stroke={18}
          track={palette.nightLift}
          face={palette.nightDeep}
          fill={paused ? palette.sun : palette.progressGreen}
        >
          <Art name={artForIcon(quest.icon) ?? "stretch"} size={92} />
          <Text style={styles.timer} maxFontSizeMultiplier={1.2}>{mmss(remaining)}</Text>
          <Text style={styles.state}>{paused ? "Paused" : "Keep moving"}</Text>
        </ProgressRing>
        <Text style={styles.reward}>+{quest.xpReward} XP when the timer ends</Text>
      </View>

      <View style={styles.controls}>
        <Button
          label={paused ? "Resume" : "Pause"}
          icon={paused ? "play" : "pause"}
          variant="secondary"
          onPress={() => {
            tapFeedback();
            if (!attempt) return;
            flushElapsed();
            const store = useGameStore.getState();
            if (paused) store.resumeQuest(attempt.id); else store.pauseQuest(attempt.id);
          }}
          style={styles.control}
        />
        <Button
          label="Finish"
          icon="checkmark"
          variant="dark"
          onPress={finish}
          disabled={!attempt || !hydrated}
          style={styles.control}
        />
      </View>
    </SkyScene>
  );
}

const RING = 288;

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: spacing.lg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.xl },
  timer: { ...type.number, fontSize: 60, lineHeight: 70, letterSpacing: -2, color: colors.onNight },
  state: { ...type.body, color: colors.onNightDim },
  reward: { ...type.heading, color: palette.sun },
  controls: { flexDirection: "row", gap: spacing.md },
  control: { flex: 1 },
  missing: { ...type.body },
});
