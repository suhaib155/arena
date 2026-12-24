/**
 * The first thing a genuinely fresh user sees: the loop drawing itself, one
 * line, and one button.
 *
 * "Start playing" enters as a guest and Google is offered beside it. Sign-in
 * is never a hard blocker, because the product still works locally and some
 * builds ship with no account service at all. Neither starts before the player
 * has answered the consent sheet, which opens on the first tap.
 *
 * Deliberately absent: a disabled Google button (an unavailable provider must
 * not be advertised as a control), wallet sign-in (it lives in Account), any
 * identifier, token or backend host name, and any permission prompt.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { ConsentSheet } from "@/components/ConsentSheet";
import { LegalLinks } from "@/components/LegalAcceptance";
import { LoopFilm, useLoopFrames } from "@/components/LoopFilm";
import { NightStatusBar } from "@/components/NightStatusBar";
import { SignInOptions } from "@/components/SignInOptions";
import { SkyScene } from "@/components/SkyScene";
import { LoopMark } from "@/components/LoopMark";
import { colors, palette, radius, spacing, type } from "@/theme";
import { useAuthStore } from "@/store/useAuthStore";
import { useGameStore } from "@/store/useGameStore";
import { useLegalAcceptance } from "@/hooks/useEducation";
import { isBackendConfigured } from "@/services/identityApi";
import { authErrorMessage } from "@/lib/emailAuth";
import { isAuthBusy } from "@/lib/authLifecycle";
import { tapFeedback, successFeedback } from "@/lib/haptics";

const FILM = { frameMs: 90, restMs: 2200 } as const;

/** Its own component, so a frame redraws the picture and not the screen. */
function WelcomeFilm({ size, playing }: { size: number; playing: boolean }) {
  const frame = useLoopFrames({ ...FILM, playing });
  return <LoopFilm frame={frame} size={size} style={styles.film} />;
}

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const status = useAuthStore((s) => s.status);
  const operation = useAuthStore((s) => s.operation);
  const restoreErrorCode = useAuthStore((s) => s.restoreErrorCode);
  const retryRestore = useAuthStore((s) => s.retryRestore);
  const chooseLocalBeta = useGameStore((s) => s.chooseLocalBeta);
  const markSignedIn = useGameStore((s) => s.markSignedIn);
  const firstRunStage = useGameStore((s) => s.firstRun.stage);

  const backendConfigured = isBackendConfigured();
  const busy = isAuthBusy(operation);
  /* Conflicting actions are gated only for the brief moment a request is in
     flight, so playing as a guest can never leave an unseen verification
     landing afterwards and changing first-run state behind the user's back.
     No cancellation infrastructure, no polling — just a short, honest lock. */
  const [formBusy, setFormBusy] = useState(false);
  const accepted = useLegalAcceptance();
  const locked = busy || formBusy;

  /* Whatever the player tapped waits here while the sheet is open. */
  const [asking, setAsking] = useState(false);
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const answer = useRef<((agreed: boolean) => void) | null>(null);
  const confirmStart = (): Promise<boolean> => {
    if (accepted) return Promise.resolve(true);
    answer.current?.(false);
    setAsking(true);
    return new Promise((resolve) => { answer.current = resolve; });
  };
  const settle = (agreed: boolean) => {
    setAsking(false);
    answer.current?.(agreed);
    answer.current = null;
  };

  /* The SERVER decides when someone is signed in. First-run state only follows
     that confirmation — never an optimistic local guess. Advancing the stage
     is what moves the app to the intro (the root layout owns navigation). */
  useEffect(() => {
    if (status === "signedIn" && firstRunStage === "account" && accepted) {
      successFeedback();
      markSignedIn();
    }
  }, [status, firstRunStage, markSignedIn, accepted]);

  const onStartPlaying = async () => {
    if (locked) return; // never start a second transition mid-request
    tapFeedback();
    if (await confirmStart()) chooseLocalBeta();
  };

  const film = Math.min(width - spacing.lg, height * 0.46, 420);

  return (
    <Screen edgeTop={false} style={styles.screen}>
      <NightStatusBar />
      <SkyScene time="night" style={StyleSheet.absoluteFill} />
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.lg }]} showsVerticalScrollIndicator={false}>
        <View style={styles.brandRow}>
          <LoopMark size={24} color={palette.progressGreen} coreColor={palette.night} />
          <Text style={styles.brand}>MovenRun</Text>
        </View>

        <WelcomeFilm size={film} playing={focused && !asking} />

        <View style={styles.words}>
          <Text style={styles.h1} accessibilityRole="header">Make the city your playground.</Text>
          <Text style={styles.lede}>Walk or run a loop. Watch it fill the map.</Text>
        </View>

        <View style={styles.actions}>
          <Button label="Start playing" icon="walk" disabled={locked} onPress={() => { void onStartPlaying(); }} />
          {backendConfigured ? (
            <SignInOptions compact agreed={accepted} confirmStart={confirmStart} onBusyChange={setFormBusy} />
          ) : (
            <Text style={styles.note}>Progress sync is unavailable. You can still start moving.</Text>
          )}
          {/* A restore Retry belongs ONLY to a failed session restoration. A
              failed sign-in is shown inside the sign-in block; offering
              "Retry" for it would run the wrong operation entirely. */}
          {restoreErrorCode ? (
            <View style={styles.restoreBox} accessibilityLiveRegion="polite">
              <Text style={styles.note}>{authErrorMessage(restoreErrorCode)}</Text>
              <Button
                label="Retry"
                variant="dark"
                icon="refresh-outline"
                disabled={locked}
                onPress={() => {
                  tapFeedback();
                  void retryRestore();
                }}
              />
            </View>
          ) : null}
          <View style={styles.legal}><LegalLinks onNight /></View>
        </View>
      </ScrollView>
      <ConsentSheet visible={asking} onClose={() => settle(false)} onAgreed={() => settle(true)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0, backgroundColor: palette.night },
  content: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  brandRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm },
  brand: { ...type.heading, fontSize: 20, color: colors.onNight },
  film: { alignSelf: "center", marginVertical: "auto" },
  words: { gap: spacing.sm, marginBottom: spacing.xl },
  h1: { ...type.display, fontSize: 41, lineHeight: 43, letterSpacing: -1.6, color: colors.onNight, textAlign: "center" },
  lede: { ...type.body, fontSize: 17, lineHeight: 24, color: colors.onNightDim, textAlign: "center" },
  actions: { gap: spacing.md },
  note: { ...type.caption, color: colors.onNightDim, textAlign: "center" },
  restoreBox: { gap: spacing.md, backgroundColor: palette.nightLift, borderRadius: radius.lg, padding: spacing.lg },
  legal: { alignItems: "center" },
});
