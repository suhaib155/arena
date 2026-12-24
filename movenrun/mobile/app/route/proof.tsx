import { useEffect, useMemo, useRef, useState } from "react";
import { AppState, Image, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";
import { captureRef, releaseCapture } from "react-native-view-shot";
import { shareVisualSummary } from "@/lib/visualShare";
import { ensureShareCacheClean } from "@/services/shareCache";
import { onVerificationPrivacyReset, verificationGeneration } from "@/services/verificationPrivacy";
import { useLocalSearchParams } from "expo-router";
import { Screen } from "@/components/Screen";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Button } from "@/components/Button";
import { IconTile } from "@/components/IconTile";
import { LoopMark } from "@/components/LoopMark";
import { SkyScene } from "@/components/SkyScene";
import { StatStrip } from "@/components/StatStrip";
import { colors, ink, palette, pressFade, radius, shadows, spacing, type } from "@/theme";
import { formatPace } from "@/lib/geo";
import { MovenMap, type MovenMapHandle } from "@/components/map/MovenMap";
import { RouteMotif } from "@/components/RouteMotif";
import { DEFAULT_PRIVACY_RADIUS_M, redactEndpoints } from "@/lib/mapGeometry";
import { getLastSession, isSessionPrivacyCurrent, subscribeVerification } from "@/services/moveSession";
import { useGameStore } from "@/store/useGameStore";
import { computePassport } from "@/lib/routePassport";
import { buildProof, runTitle } from "@/lib/routeProof";
import { hasDrawableRoute } from "@/lib/routeMapState";
import { SHARE_CARD_SLOT, SHARE_CARD_STATUS, shareCardRoute } from "@/lib/shareCard";
import type { RouteOutcome } from "@/lib/routeTrust";
import { getClubById } from "@/data/clubs";
import { tapFeedback } from "@/lib/haptics";

function num(v: string | string[] | undefined, fallback = 0): number {
  const s = Array.isArray(v) ? v[0] : v;
  const n = Number(s);
  return Number.isFinite(n) ? n : fallback;
}
function str(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

const VALID_OUTCOMES: RouteOutcome[] = ["saved", "captured", "defended", "summary-only"];

function fmtKm(meters: number): string {
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;
}
function fmtDuration(seconds: number): string {
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(h > 0 ? 2 : 1, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** The walk this card is about, if it is the one still held. A past walk opened
 *  from the history must not be drawn with the route of a newer one. */
function heldWalk(at: string) {
  const held = getLastSession();
  return held && isSessionPrivacyCurrent(held) && new Date(held.finishedAt).toISOString() === at ? held : null;
}

/** A temporary image export of the same redacted route shown on this screen. */
export default function RouteProofScreen() {
  const params = useLocalSearchParams();

  const selectedClub = getClubById(useGameStore((s) => s.selectedClubId));
  const history = useGameStore((s) => s.routeTrustHistory);
  const zonesOwned = useGameStore((s) => s.zones.length);
  const timesDefended = useGameStore((s) => s.timesDefended);
  const markViewedProof = useGameStore((s) => s.markViewedProof);
  useEffect(() => {
    markViewedProof();
  }, [markViewedProof]);
  const passport = computePassport(history, { zonesOwned, timesDefended });

  const rawOutcome = str(params.outcome) as RouteOutcome;
  const outcome: RouteOutcome = VALID_OUTCOMES.includes(rawOutcome) ? rawOutcome : "summary-only";
  const distanceMeters = num(params.distanceMeters);
  const durationSeconds = num(params.durationSeconds);
  const zones = num(params.zones);

  const proof = buildProof({
    createdAt: str(params.at) || undefined,
    distanceMeters,
    durationSeconds,
    trustScore: num(params.score),
    trustLabel: str(params.label) || "Not evaluated",
    routeOutcome: outcome,
    zonesTouched: zones,
    defendedCount: num(params.defended),
    clubName: selectedClub?.name ?? null,
    passportLabel: passport.reviewedRouteCount > 0 ? passport.readinessLabel : null,
  });

  const pace = formatPace(distanceMeters, durationSeconds * 1000);

  /* The finished session still held in memory. Null when this screen was
     reached without one, or after a privacy reset spent it — in which case the
     card simply shows no map rather than an emptier one. */
  const [hideEnds, setHideEnds] = useState(true);
  const [session, setSession] = useState(() => {
    return heldWalk(str(params.at));
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [snapshot, setSnapshot] = useState<string | null | undefined>(undefined);
  const mapRef = useRef<MovenMapHandle>(null);
  const cardRef = useRef<View>(null);
  const active = useRef(false);
  const revision = useRef(0);
  const files = useRef(new Set<string>());
  const imageReady = useRef<null | { resolve(): void; reject(error: Error): void }>(null);
  const mounted = useRef(true);
  async function removeFile(uri: string) {
    files.current.delete(uri);
    releaseCapture(uri);
    await FileSystem.deleteAsync(uri, { idempotent: true });
  }
  function cancel() {
    revision.current += 1;
    imageReady.current?.reject(new Error("share_cancelled"));
    imageReady.current = null;
    for (const file of files.current) void removeFile(file).catch(() => {});
    if (mounted.current) setSnapshot(undefined);
  }
  useEffect(() => {
    mounted.current = true;
    const unsubscribe = subscribeVerification(() => {
      if (heldWalk(str(params.at)) !== session) { cancel(); setSession(heldWalk(str(params.at))); }
    });
    const reset = onVerificationPrivacyReset(() => { cancel(); setSession(null); });
    return () => { mounted.current = false; cancel(); unsubscribe(); reset(); };
  }, [session]);
  const routePoints = useMemo(() => {
    if (session === null) return [];
    return hideEnds ? redactEndpoints(session.points) : session.points;
  }, [session, hideEnds]);
  const mapPauses = useMemo(() => session?.session?.pauses ?? [], [session]);
  /* What this card has on it, decided from the uncut walk. One name for the condition the
     status chip, the map slot and the endpoint notice all branch on, so they
     cannot end up disagreeing about what the card is showing. */
  const card = shareCardRoute({
    heldRouteDrawable: session === null ? null : hasDrawableRoute(session.points, mapPauses),
    visiblePoints: routePoints.length,
    distanceMeters,
  });
  const holdsRoute = card === "route" || card === "hidden";

  const onShare = async () => {
    if (active.current) return;
    active.current = true;
    setBusy(true); setError(""); tapFeedback();
    const version = revision.current;
    const generation = verificationGeneration();
    const current = () => mounted.current && version === revision.current && generation === verificationGeneration() &&
      (!session || (getLastSession() === session && isSessionPrivacyCurrent(session)));
    try {
      await ensureShareCacheClean();
      if (!(await Sharing.isAvailableAsync())) throw new Error("sharing_unavailable");
      await shareVisualSummary({
        current,
        captureMap: async () => {
          const uri = card === "route" ? await mapRef.current?.capture() ?? null : null;
          if (uri) files.current.add(uri);
          return uri;
        },
        prepareCard: (uri) => new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => { imageReady.current = null; reject(new Error("image_timeout")); }, 8000);
          imageReady.current = { resolve: () => { clearTimeout(timeout); imageReady.current = null; resolve(); },
            reject: (e) => { clearTimeout(timeout); imageReady.current = null; reject(e); } };
          setSnapshot(uri);
        }),
        captureCard: async () => {
          const uri = await captureRef(cardRef, { format: "png", quality: 1, result: "tmpfile" });
          files.current.add(uri); return uri;
        },
        shareImage: async (uri) => {
          await Sharing.shareAsync(uri, { mimeType: "image/png", UTI: "public.png", dialogTitle: "Share your move" });
          // Some Android recipients read the URI after the chooser returns.
          // Keep it until returning to MovenRun, bounded to two minutes.
          if (AppState.currentState !== "active" && current()) await new Promise<void>((resolve) => {
            const finish = () => { clearTimeout(timeout); listener.remove(); reset(); resolve(); };
            const listener = AppState.addEventListener("change", (state) => { if (state === "active") finish(); });
            const reset = onVerificationPrivacyReset(finish);
            const timeout = setTimeout(finish, 120_000);
          });
        },
        remove: removeFile,
      });
    } catch {
      if (current()) setError("Couldn’t share the image. Try again, or share text details below.");
    } finally {
      active.current = false;
      if (mounted.current) { setBusy(false); setSnapshot(undefined); }
    }
  };

  return (
    <Screen>
      <ScreenHeader title="Share your move" />

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} removeClippedSubviews={false}>
          <View ref={cardRef} collapsable={false} style={styles.card}>
            <SkyScene time="night" style={styles.cardInner}>
              <View style={styles.brandRow}>
                <LoopMark size={26} color={palette.progressGreen} />
                <Text style={styles.brand}>MovenRun</Text>
                <View style={styles.statusChip}>
                  <Text style={styles.statusChipText}>
                    {SHARE_CARD_STATUS[card]}
                  </Text>
                </View>
              </View>

              {/* The walk itself, on real ground. Shown only when the session is
                  still in memory: there is no stand-in map for a route this
                  screen does not have. */}
              {card === "route" ? (
                snapshot !== undefined ? (
                  snapshot ? <Image source={{ uri: snapshot }} style={styles.shareMap} resizeMode="contain"
                    onLoad={() => requestAnimationFrame(() => imageReady.current?.resolve())} onError={() => imageReady.current?.reject(new Error("image_load"))} /> :
                  <View style={[styles.shareMap, styles.noMap]} onLayout={() => imageReady.current?.resolve()}><Text style={styles.cardNote}>Map unavailable</Text></View>
                ) : <MovenMap
                  key={String(hideEnds)}
                  ref={mapRef}
                  points={routePoints}
                  pauses={mapPauses}
                  interactive={false}
                  style={styles.shareMap}
                  accessibilityLabel={
                    hideEnds
                      ? "Map of your route, with the areas around the start and finish hidden"
                      : "Map of your full route, including the start and finish"
                  }
                />
              ) : (
                /* No route, so no map, and no drawn stand-in for one. */
                <View
                  style={styles.noRoute}
                  onLayout={() => { if (snapshot === null) imageReady.current?.resolve(); }}
                  key={String(snapshot)}
                >
                  <RouteMotif size={38} />
                  <Text style={styles.cardNote}>{SHARE_CARD_SLOT[card]}</Text>
                </View>
              )}

              <View>
                <Text style={styles.runTitle}>{str(params.title) || runTitle(outcome)}</Text>
                <Text style={styles.distance} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
                  {fmtKm(distanceMeters)}
                </Text>
              </View>
              <StatStrip
                onNight
                stats={[
                  { value: fmtDuration(durationSeconds), label: "time" },
                  { value: pace ?? "—", label: "pace per km" },
                ]}
              />
              {/* What the picture shows of the start and finish is written on
                  the picture, and only when there is a route to hide. */}
              {holdsRoute ? (
                <Text style={styles.cardNote}>{hideEnds ? "Start and finish hidden" : "Full route visible"}</Text>
              ) : null}
            </SkyScene>
          </View>

          {holdsRoute ? (
            <Pressable
              disabled={busy}
              style={pressFade(styles.privacyRow)}
              onPress={() => {
                tapFeedback();
                cancel();
                setHideEnds((on) => !on);
              }}
              accessibilityRole="switch"
              accessibilityState={{ checked: hideEnds }}
              accessibilityLabel="Hide the start and finish of the route"
              accessibilityHint={`Hides everything within ${DEFAULT_PRIVACY_RADIUS_M} metres of where you started and stopped`}
            >
              <IconTile icon={hideEnds ? "lock-closed-outline" : "eye-outline"} />
              <View style={styles.privacyBody}>
                <Text style={styles.privacyTitle}>{hideEnds ? "Start and finish hidden" : "Full route shown"}</Text>
                <Text style={styles.privacyText}>
                  {hideEnds
                    ? `The first and last ${DEFAULT_PRIVACY_RADIUS_M} m stay off the picture. Tap to show them.`
                    : "Anyone you send this to can see where you started. Tap to hide it."}
                </Text>
              </View>
            </Pressable>
          ) : null}
      </ScrollView>

      <View style={styles.footer}>
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <Button label="Share summary" icon="share-outline" loading={busy} onPress={onShare} />
        <Button label="Share text details" variant="ghost" disabled={busy} onPress={() => {
          void Share.share({ message: proof.shareText }).catch(() => setError("Couldn’t open sharing. Please try again."));
        }} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1, paddingTop: spacing.sm, paddingBottom: spacing.md, gap: spacing.md },

  card: { borderRadius: radius.xl, overflow: "hidden", backgroundColor: palette.night },
  cardInner: { padding: spacing.lg, gap: spacing.lg },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  brand: { ...type.heading, color: colors.onNight, flex: 1 },
  statusChip: { backgroundColor: palette.nightDeep, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 5 },
  statusChipText: { ...type.captionStrong, color: colors.onNight },
  shareMap: { height: 260, width: "100%", borderRadius: radius.lg, overflow: "hidden" },
  noMap: { alignItems: "center", justifyContent: "center", backgroundColor: palette.nightDeep },
  noRoute: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: palette.nightDeep,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  runTitle: { ...type.heading, color: colors.onNightDim },
  distance: { ...type.number, fontSize: 60, lineHeight: 68, letterSpacing: -2, color: palette.sun },
  cardNote: { ...type.caption, color: colors.onNightDim },

  privacyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 72,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  privacyBody: { flex: 1, gap: 1 },
  privacyTitle: { ...type.heading, fontSize: 17 },
  privacyText: { ...type.caption },

  footer: { paddingVertical: spacing.md, gap: spacing.sm },
  error: { ...type.caption, color: ink.coral, textAlign: "center" },
});
