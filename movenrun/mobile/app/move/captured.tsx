import { useCallback, useEffect } from "react";
import { BackHandler, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Art } from "@/components/Art";
import { Button } from "@/components/Button";
import { ConfettiBurst } from "@/components/ConfettiBurst";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { LoopFilm, useLoopFrames } from "@/components/LoopFilm";
import { MovementMetric } from "@/components/MovementMetric";
import { NightStatusBar } from "@/components/NightStatusBar";
import { Screen } from "@/components/Screen";
import { SkyScene } from "@/components/SkyScene";
import { NavRow } from "@/components/NavRow";
import { isBackendConfigured } from "@/services/identityApi";
import { useAuthStore } from "@/store/useAuthStore";
import { colors, palette, radius, spacing, type } from "@/theme";
import { useGameStore } from "@/store/useGameStore";
import { clearLastSession } from "@/services/moveSession";
import { successFeedback } from "@/lib/haptics";

const FRAME_MS = 42;
/** Start a little before the line closes, so the fill is the first thing seen. */
const FILM = { from: 12, frameMs: FRAME_MS } as const;
const LANDED_MS = (26 - FILM.from) * FRAME_MS;

/**
 * The capture moment. A new place plays the park loop closing, filling and
 * lifting; a defended one shows the shield. Neither is a map: nothing on this
 * screen claims to be the streets that were walked.
 */
export default function ZoneCapturedScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  /* On a short phone the picture gives way, so the result is read whole. */
  const picture = height < 720 ? 200 : 300;
  const { id, kind, defended } = useLocalSearchParams<{
    id: string;
    kind?: string;
    defended?: string;
  }>();
  const zone = useGameStore((s) => s.zones.find((z) => z.id === id));
  const isDefend = kind === "defended";
  const defendedCount = Number(defended ?? "0") || 0;
  /* Asked once, after the first real place, and never in the way: there is now
     something worth keeping. It promises only what signing in does. */
  const guest = useAuthStore((s) => s.status === "signedOut");
  const firstPlace = useGameStore((s) => s.zones.length === 1) && !isDefend;
  const offerSignIn = guest && firstPlace && isBackendConfigured();
  const frame = useLoopFrames(FILM);

  useEffect(() => { successFeedback(); }, []);

  const done = useCallback(() => {
    clearLastSession();
    router.dismissAll();
  }, [router]);

  /* Hardware Back leaves the same way the button does. Popping this screen
     instead would navigate away with the finished session — its route
     coordinates and display seed — still held in module memory. Nothing here is
     unsaved: the save that produced this celebration already completed, so
     there is nothing to confirm. */
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { done(); return true; });
    return () => sub.remove();
  }, [done]));

  if (!zone) {
    return (
      <Screen style={styles.screen}>
        <NightStatusBar />
        <View style={styles.missing}>
          <Text style={styles.missingText}>Place not found.</Text>
          <Button label="Back to Today" variant="secondary" onPress={done} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen edgeTop={false} style={styles.screen}>
      <NightStatusBar />
      <SkyScene time="night" style={[StyleSheet.absoluteFill]} />
      {/* Scrollable celebration, pinned actions: at the largest supported font
          on a 320x640 screen the words are taller than the space left, so the
          column scrolls instead of clipping. */}
      <ScrollView
        style={styles.centerScroll}
        contentContainerStyle={[styles.center, { paddingTop: insets.top + spacing.lg }]}
        showsVerticalScrollIndicator={false}
      >
        <View>
          {isDefend ? <Art name="shield" size={Math.min(230, picture)} /> : <LoopFilm frame={frame} size={picture} />}
          <ConfettiBurst delay={isDefend ? 0 : LANDED_MS} spread={190} />
        </View>
        <FadeSlideIn delay={isDefend ? 0 : LANDED_MS - 100}>
          <View style={styles.words}>
            <Text style={styles.title} accessibilityRole="header">{isDefend ? "Place defended" : "Place added"}</Text>
            <Text style={styles.name}>{zone.name}</Text>
            {!isDefend && defendedCount > 0 ? (
              <Text style={styles.also}>
                Also defended {defendedCount} of your places on the way.
              </Text>
            ) : null}
          </View>
        </FadeSlideIn>
        <View style={styles.meters}>
          <MovementMetric value={isDefend ? "+10" : `${zone.controlPercent}%`} label="control" onNight />
          <View style={styles.divider} />
          <MovementMetric value={`${zone.defensePercent}%`} label="defense" onNight />
        </View>
        {offerSignIn ? (
          <View style={styles.offer}>
            <NavRow
              icon="shield-checkmark-outline"
              title="Keep your next moves safe"
              subtitle="Sign in and each move you save is checked and kept in your account."
              onPress={() => {
                done();
                router.push("/account");
              }}
            />
          </View>
        ) : null}
        <Text style={styles.noteText}>
          Your ground is a personal preview kept on this device. It is not
          ownership of a place and never pays out.
        </Text>
      </ScrollView>

      <View style={styles.footer}>
        <Button label="Back to Today" icon="home" onPress={done} />
        <Button
          label="View place"
          icon="map-outline"
          variant="dark"
          onPress={() => router.push({ pathname: "/zone/[id]", params: { id: zone.id } })}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0, backgroundColor: palette.night },
  centerScroll: { flex: 1 },
  /* `flexGrow` keeps the celebration vertically centred while it fits, and lets
     it scroll once large text makes it taller than the screen. */
  center: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: spacing.lg, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  words: { alignItems: "center", gap: spacing.xs },
  title: { ...type.display, fontSize: 44, lineHeight: 48, letterSpacing: -1.4, color: colors.onNight, textAlign: "center" },
  name: { ...type.title, color: palette.progressGreen, textAlign: "center" },
  also: { ...type.body, color: colors.onNightDim, textAlign: "center" },
  offer: { alignSelf: "stretch" },
  meters: { flexDirection: "row", alignSelf: "stretch", alignItems: "center", backgroundColor: palette.nightLift, borderRadius: radius.lg, paddingVertical: spacing.md },
  divider: { width: 2, alignSelf: "stretch", marginVertical: 8, backgroundColor: palette.night },
  noteText: { ...type.caption, textAlign: "center", color: colors.onNightDim, paddingHorizontal: spacing.lg },
  footer: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  missing: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.lg },
  missingText: { ...type.body, color: colors.onNight },
});
