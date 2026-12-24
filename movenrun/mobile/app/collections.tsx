import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BadgeStamp } from "@/components/BadgeStamp";
import { NightStatusBar } from "@/components/NightStatusBar";
import { PageFoot } from "@/components/PageFoot";
import { Screen } from "@/components/Screen";
import { ScreenHeader } from "@/components/ScreenHeader";
import { SectionHeader } from "@/components/SectionHeader";
import { SkyScene } from "@/components/SkyScene";
import { BottomSheet } from "@/components/BottomSheet";
import { Button } from "@/components/Button";
import { ScalePress } from "@/components/ScalePress";
import { XPBar } from "@/components/XPBar";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { colors, fonts, palette, radius, spacing, type } from "@/theme";
import { useGameStore } from "@/store/useGameStore";
import { zoneStatus } from "@/lib/territory";
import { buildCollections, type Badge } from "@/lib/zoneCollections";
import { buildCollectionsView, lockedRequirement } from "@/lib/collectionsView";
import { tapFeedback } from "@/lib/haptics";

/**
 * Medals — the whole collection on open shelves.
 *
 * The one to chase next stands in the scene at the top; every other medal is on
 * its shelf, painted once earned and bare clay until then, so what is left to
 * do is visible without opening anything. Medals are local progress (no
 * rewards, rarity, value, or ownership). Logic is unchanged (buildCollections).
 */
export default function CollectionsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const zones = useGameStore((s) => s.zones);
  const timesDefended = useGameStore((s) => s.timesDefended);
  const selectedClubId = useGameStore((s) => s.selectedClubId);
  const routeTrustHistory = useGameStore((s) => s.routeTrustHistory);
  const viewedRoutePassport = useGameStore((s) => s.viewedRoutePassport);
  const viewedRouteProof = useGameStore((s) => s.viewedRouteProof);
  const [openId, setOpenId] = useState<string | null>(null);

  const view = useMemo(() => {
    const atRiskOrWorse = zones.filter((z) => zoneStatus(z).health !== "yours").length;
    const overview = buildCollections({
      savedRoutes: routeTrustHistory.length,
      cleanRoutes: routeTrustHistory.filter((r) => r.riskFlags.length === 0).length,
      hasStrongTrust: routeTrustHistory.some((r) => r.trustLabel === "Strong"),
      zonesCaptured: zones.length,
      atRiskOrWorse,
      timesDefended,
      fortifyCount: zones.reduce((s, z) => s + (z.fortifyCount ?? 0), 0),
      hasClub: selectedClubId != null,
      viewedPassport: viewedRoutePassport,
      viewedProof: viewedRouteProof,
    });
    return buildCollectionsView(overview);
  }, [zones, timesDefended, selectedClubId, routeTrustHistory, viewedRoutePassport, viewedRouteProof]);

  const badges = view.collections.flatMap((c) => c.badges);
  const open = badges.find((b) => b.id === openId) ?? null;
  const next = view.nextBadge;
  const medal = Math.min(116, Math.floor((width - spacing.lg * 2 - spacing.sm * 2) / 3));
  const show = (id: string | null) => {
    tapFeedback();
    setOpenId(id);
  };

  return (
    <Screen edgeTop={false} edgeBottom={false} nightTop style={styles.screen}>
      <NightStatusBar />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <SkyScene time="night" style={[styles.hero, { paddingTop: insets.top }]}>
          <ScreenHeader title="Medals" onNight />
          {next ? (
            <ScalePress to={0.98} onPress={() => show(next.id)} style={styles.next} accessibilityRole="button" accessibilityLabel={`Next medal: ${next.title}, ${next.current} of ${next.target}. ${next.description}`}>
              <BadgeStamp id={next.id} status="unlocked" size={148} />
              <View style={styles.nextWords}>
                <Text style={styles.nextKicker}>Next medal</Text>
                <Text style={styles.nextTitle}>{next.title}</Text>
                <Text style={styles.nextDetail}>{next.description}</Text>
              </View>
            </ScalePress>
          ) : (
            <View style={styles.next}>
              <BadgeStamp id="all-healthy" status="unlocked" size={148} />
              <Text style={[styles.nextTitle, styles.nextWords]}>Every medal earned</Text>
            </View>
          )}
          <View style={styles.total}>
            <XPBar progress={next ? next.current / next.target : 1} fill={palette.sun} onNight />
            <View style={styles.totalRow}>
              {next ? <Text style={styles.totalText}>{next.current} of {next.target}</Text> : null}
              <Text style={styles.totalNote}>{view.unlocked} of {view.total} medals earned</Text>
            </View>
          </View>
        </SkyScene>

        {!view.hasProgress ? (
          <View style={styles.start}>
            <Text style={styles.startText}>Save a route or close a loop to earn your first medal.</Text>
            <Button label="Start Move" icon="walk" onPress={() => { tapFeedback(); router.push("/move"); }} />
          </View>
        ) : null}

        {view.collections.map((c, i) => (
          <FadeSlideIn key={c.name} delay={STAGGER_MS * (i + 1)}>
            <View style={styles.shelf}>
              <SectionHeader title={c.name} trailing={`${c.unlocked}/${c.total}`} />
              <View style={styles.row}>
                {c.badges.map((b) => <Medal key={b.id} badge={b} size={medal} onPress={() => show(b.id)} />)}
              </View>
            </View>
          </FadeSlideIn>
        ))}

        <Text style={styles.footerNote}>
          Medals are in-app progress. They have no cash value and grant no
          ownership.
        </Text>
        <PageFoot />
      </ScrollView>

      <BottomSheet visible={open !== null} onClose={() => setOpenId(null)}>
        {open ? (
          <View style={styles.sheet}>
            <BadgeStamp id={open.id} status={open.status} size={196} />
            <Text style={styles.sheetTitle} accessibilityRole="header">{open.title}</Text>
            <Text style={styles.sheetText}>{open.status === "unlocked" ? open.description : lockedRequirement(open)}</Text>
            <View style={styles.sheetBar}>
              <XPBar progress={open.current / open.target} />
              <Text style={styles.sheetState}>{open.status === "unlocked" ? "Earned" : `${open.current} of ${open.target}`}</Text>
            </View>
            <Button label="Done" variant="secondary" onPress={() => setOpenId(null)} style={styles.sheetButton} />
          </View>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

function Medal({ badge, size, onPress }: { badge: Badge; size: number; onPress: () => void }) {
  const earned = badge.status === "unlocked";
  return (
    <ScalePress
      to={0.94}
      onPress={onPress}
      style={[styles.medal, { width: size }]}
      accessibilityRole="button"
      accessibilityLabel={`${badge.title}, ${earned ? "earned" : `${badge.current} of ${badge.target}`}. ${badge.description}`}
    >
      <BadgeStamp id={badge.id} status={badge.status} size={size - 6} />
      <Text style={[styles.medalName, earned ? null : styles.medalNameOff]} numberOfLines={2}>{badge.title}</Text>
      {badge.status === "in-progress" ? (
        <View style={styles.medalBar}><XPBar progress={badge.current / badge.target} height={8} /></View>
      ) : null}
    </ScalePress>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0 },
  content: { flexGrow: 1, gap: spacing.xl },
  hero: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, borderBottomLeftRadius: radius.xl + 6, borderBottomRightRadius: radius.xl + 6 },
  next: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  nextWords: { flex: 1, gap: 3 },
  nextKicker: { ...type.kicker, color: palette.progressGreen },
  nextTitle: { ...type.title, fontSize: 27, lineHeight: 31, color: colors.onNight },
  nextDetail: { ...type.body, fontSize: 14, lineHeight: 20, color: colors.onNightDim },
  total: { gap: spacing.sm, marginTop: spacing.sm },
  totalRow: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: spacing.sm },
  totalNote: { ...type.caption, fontSize: 14, color: colors.onNightDim },
  totalText: { ...type.captionStrong, fontSize: 14, color: colors.onNight },
  start: { paddingHorizontal: spacing.lg, gap: spacing.md },
  startText: { ...type.body, textAlign: "center" },
  shelf: { paddingHorizontal: spacing.lg, gap: spacing.md },
  row: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.sm, rowGap: spacing.lg },
  medal: { alignItems: "center", gap: 6 },
  medalName: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 17, textAlign: "center", color: colors.text },
  medalNameOff: { color: colors.textDim },
  medalBar: { alignSelf: "stretch", paddingHorizontal: spacing.md },
  footerNote: { ...type.caption, color: colors.textFaint, textAlign: "center", paddingHorizontal: spacing.xl },
  sheet: { alignItems: "center", gap: spacing.sm },
  sheetTitle: { ...type.display, fontSize: 30, lineHeight: 34, textAlign: "center" },
  sheetText: { ...type.body, textAlign: "center" },
  sheetBar: { alignSelf: "stretch", gap: spacing.sm, marginTop: spacing.sm },
  sheetState: { ...type.captionStrong, textAlign: "center" },
  sheetButton: { alignSelf: "stretch", marginTop: spacing.sm },
});
