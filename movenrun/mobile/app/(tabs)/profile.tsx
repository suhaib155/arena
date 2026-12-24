import { useMemo, useRef } from "react";
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { useRouter, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { NightStatusBar } from "@/components/NightStatusBar";
import { Screen } from "@/components/Screen";
import { SectionHeader } from "@/components/SectionHeader";
import { NavRow } from "@/components/NavRow";
import { EmptyState } from "@/components/EmptyState";
import { Land } from "@/components/Land";
import { LevelRing } from "@/components/LevelRing";
import { SkyScene } from "@/components/SkyScene";
import { StatStrip } from "@/components/StatStrip";
import { StreakWeek } from "@/components/StreakWeek";
import { Art } from "@/components/Art";
import { BadgeStamp } from "@/components/BadgeStamp";
import { PageFoot } from "@/components/PageFoot";
import { RowGroup } from "@/components/RowGroup";
import { ScalePress } from "@/components/ScalePress";
import { XPBar } from "@/components/XPBar";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { colors, fonts, ink, palette, pressFade, radius, shadows, spacing, type } from "@/theme";
import { useGameStore, useStreak } from "@/store/useGameStore";
import { useAuthStore } from "@/store/useAuthStore";
import { landName, nextLandAddition } from "@/lib/land";
import { getLevelInfo } from "@/lib/leveling";
import { zoneStatus } from "@/lib/territory";
import { getClubById, CLUBS } from "@/data/clubs";
import { rankClubs, sessionsThisWeek } from "@/lib/clubs";
import { computePassport } from "@/lib/routePassport";
import { createTapGuard } from "@/lib/tapGuard";
import { buildCollections } from "@/lib/zoneCollections";
import { buildWeeklyRecap } from "@/lib/weeklyRecap";
import { buildSeasonObjectives } from "@/lib/seasonObjectives";
import { buildCityDistricts } from "@/lib/cityDistricts";
import { buildProfileIdentity } from "@/lib/profileView";
import { tapFeedback } from "@/lib/haptics";
import { activityTimeLabel, getLocalDateKey } from "@/lib/date";
import { formatDistance } from "@/lib/geo";
import { isMovementSession } from "@/lib/sessionQuest";
import { streakWeek } from "@/lib/streakWeek";
import { isFeatureInRelease } from "@/lib/releaseScope";

/** Public support inbox. Shown in Settings so help is one tap away. */
const SUPPORT_EMAIL = "info@movenrun.xyz";

/** The installed app version, for support conversations. */
const APP_VERSION = Constants.expoConfig?.version ?? null;

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // Rapid taps on "How MovenRun works" must push exactly one intro screen.
  // Replaying is read-only: it never changes persisted first-run state.
  const replayGuard = useRef(createTapGuard(1200)).current;

  const totalXp = useGameStore((s) => s.totalXp);
  const streak = useStreak();
  const history = useGameStore((s) => s.history);
  const zones = useGameStore((s) => s.zones);
  const timesDefended = useGameStore((s) => s.timesDefended);
  const selectedClubId = useGameStore((s) => s.selectedClubId);
  const selectedClub = getClubById(selectedClubId);
  const routeTrustHistory = useGameStore((s) => s.routeTrustHistory);
  const viewedRoutePassport = useGameStore((s) => s.viewedRoutePassport);
  const viewedRouteProof = useGameStore((s) => s.viewedRouteProof);
  const reset = useGameStore((s) => s.reset);

  // Identity state (server-derived, non-secret). Never rendered as ids/addresses.
  const authStatus = useAuthStore((s) => s.status);
  const authUser = useAuthStore((s) => s.user);
  const wallets = useAuthStore((s) => s.wallets);
  const identity = buildProfileIdentity({
    authStatus,
    hasUser: authUser != null,
    walletCount: wallets.length,
    hasEmbeddedWallet: wallets.some((w) => w.isEmbedded),
  });

  const dayKey = getLocalDateKey();
  const { collections, recap, seasonObjectives, city, passport, level, myRanked } = useMemo(() => {
  const statuses = zones.map((z) => ({ zone: z, status: zoneStatus(z) }));
  const atRiskCount = statuses.filter((e) => e.status.health !== "yours").length;
  const collections = buildCollections({
    savedRoutes: routeTrustHistory.length,
    cleanRoutes: routeTrustHistory.filter((r) => r.riskFlags.length === 0).length,
    hasStrongTrust: routeTrustHistory.some((r) => r.trustLabel === "Strong"),
    zonesCaptured: zones.length,
    atRiskOrWorse: atRiskCount,
    timesDefended,
    fortifyCount: zones.reduce((s, z) => s + (z.fortifyCount ?? 0), 0),
    hasClub: selectedClubId != null,
    viewedPassport: viewedRoutePassport,
    viewedProof: viewedRouteProof,
  });
  const recap = buildWeeklyRecap({
    history,
    routeTrustHistory,
    zones,
    streak,
    clubName: selectedClub?.name ?? null,
  });
  const seasonObjectives = buildSeasonObjectives({
    routesThisWeek: recap.routes,
    savedRoutes: routeTrustHistory.length,
    hasStrongTrust: routeTrustHistory.some((r) => r.trustLabel === "Strong"),
    zonesOwned: zones.length,
    atRiskOrWorse: atRiskCount,
    timesDefended,
    fortifyCount: zones.reduce((s, z) => s + (z.fortifyCount ?? 0), 0),
    hasClub: selectedClubId != null,
    streak,
    viewedPassport: viewedRoutePassport,
    viewedProof: viewedRouteProof,
    weeklyActive: recap.hasActivity,
    collectionsUnlocked: collections.unlocked,
  });
  const city = buildCityDistricts(zones);
  const passport = computePassport(routeTrustHistory, { zonesOwned: zones.length, timesDefended });
  const level = getLevelInfo(totalXp);
  const myRanked = selectedClub
    ? rankClubs(CLUBS, selectedClub.id, {
        zonesOwned: zones.length,
        timesDefended,
        totalXp,
        streak,
        sessionsThisWeek: sessionsThisWeek(history),
      }).find((r) => r.isUserClub) ?? null
    : null;
  return { collections, recap, seasonObjectives, city, passport, level, myRanked };
  }, [zones, routeTrustHistory, timesDefended, selectedClubId, selectedClub, viewedRoutePassport, viewedRouteProof, history, streak, totalXp, dayKey]);

  const addition = nextLandAddition(level.level);
  const landSize = Math.min(300, width - 96);
  /* Earned medals first, then the ones to go for, as many as fit one shelf. */
  const badges = collections.collections.flatMap((c) => c.badges);
  const shelf = [...badges.filter((b) => b.status === "unlocked").reverse(), ...badges.filter((b) => b.status !== "unlocked")].slice(0, 4);
  const medalSize = Math.min(84, Math.floor((width - spacing.lg * 4 - spacing.sm * 3) / 4));

  const go = (path: Href) => {
    tapFeedback();
    router.navigate(path);
  };
  const runReset = async () => {
    try {
      await reset();
    } catch {
      Alert.alert("Reset incomplete", "Saved route data could not be cleared. Please try again.");
    }
  };
  /* Reset wipes every move, zone and badge on this phone and cannot be undone,
     so it asks first. Cancel is the default, safe answer. */
  const onReset = () => {
    tapFeedback();
    Alert.alert(
      "Reset all progress?",
      "This clears your moves, loops, stamps and streak on this phone. It can't be undone. Your account stays signed in.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Reset progress", style: "destructive", onPress: () => { void runReset(); } },
      ],
    );
  };
  const contactSupport = () => {
    tapFeedback();
    const subject = encodeURIComponent(APP_VERSION ? `MovenRun support (v${APP_VERSION})` : "MovenRun support");
    Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${subject}`).catch(() => {
      Alert.alert("Contact support", `Email us at ${SUPPORT_EMAIL}`);
    });
  };

  return (
    <Screen edgeTop={false} edgeBottom={false} nightTop="tall" style={styles.screen}>
      <NightStatusBar />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {/* Who this is and how far they have come, on their own land. */}
        <SkyScene time="night" style={styles.hero}>
          <View style={[styles.heroTop, { paddingTop: insets.top + spacing.sm }]}>
            <View style={styles.heroWords}>
              <Text style={styles.heroTitle} accessibilityRole="header">{landName(level.level)}</Text>
              <Text style={styles.heroNote}>{identity.signedIn ? "Your land" : "Your land, saved on this phone"}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${identity.statusLabel}, level ${level.level}. ${identity.primaryActionLabel}`}
              onPress={() => go("/account")}
              style={pressFade(styles.accountPill)}
            >
              <Ionicons name={identity.signedIn ? "person" : "person-add"} size={17} color={colors.onNight} />
              <Text style={styles.accountText}>{identity.signedIn ? "Account" : "Sign in"}</Text>
            </Pressable>
          </View>
          <Land level={level.level} size={landSize} style={styles.heroLand} />
          <View style={styles.levelRow}>
            <LevelRing level={level.level} progress={level.progress} size={62} track={palette.nightDeep} face={palette.night} ink={colors.onNight} />
            <View style={styles.levelWords}>
              <Text style={styles.levelTitle}>{(level.xpForLevel - level.xpIntoLevel).toLocaleString()} XP to level {level.level + 1}</Text>
              <XPBar progress={level.progress} fill={palette.sun} onNight />
              <Text style={styles.levelNote}>{addition ? `Level ${level.level + 1} adds ${addition}.` : `${totalXp.toLocaleString()} XP so far.`}</Text>
            </View>
          </View>
          <StatStrip
            onNight
            stats={[
              { value: `${history.length}`, label: history.length === 1 ? "activity" : "activities" },
              { value: `${streak}`, label: "day streak" },
              { value: `${zones.length}`, label: zones.length === 1 ? "place" : "places" },
            ]}
          />
        </SkyScene>

        {/* The week and the medals, as pictures. Each card opens its page. */}
        <View style={styles.cards}>
          <ScalePress
            to={0.98}
            style={styles.card}
            onPress={() => go("/weekly-recap")}
            accessibilityRole="button"
            accessibilityLabel={`Weekly recap. ${recap.hasActivity ? `${formatDistance(recap.distanceMeters)} in the last 7 days` : "Your week starts with a move"}`}
          >
            <CardHead title="Your week" note={recap.hasActivity ? formatDistance(recap.distanceMeters) : "Starts with a move"} />
            <StreakWeek days={streakWeek(history)} />
          </ScalePress>

          <ScalePress
            to={0.98}
            style={styles.card}
            onPress={() => go("/collections")}
            accessibilityRole="button"
            accessibilityLabel={`Medals. ${collections.unlocked} of ${collections.total} earned`}
          >
            <CardHead title="Medals" note={`${collections.unlocked} of ${collections.total}`} />
            <View style={styles.shelf}>
              {shelf.map((badge) => <BadgeStamp key={badge.id} id={badge.id} status={badge.status} size={medalSize} />)}
            </View>
          </ScalePress>

          <ScalePress
            to={0.98}
            style={styles.card}
            onPress={() => go("/season-objectives")}
            accessibilityRole="button"
            accessibilityLabel={`Season goals. ${seasonObjectives.completed} of ${seasonObjectives.total} complete`}
          >
            <View style={styles.season}>
              <Art name="target" size={72} />
              <View style={styles.seasonWords}>
                <CardHead title="Season goals" note={`${seasonObjectives.progressPct}%`} />
                <XPBar progress={seasonObjectives.completed / Math.max(1, seasonObjectives.total)} label={`${seasonObjectives.completed} of ${seasonObjectives.total} complete`} />
              </View>
            </View>
          </ScalePress>
        </View>

        {/* Current club */}
        {isFeatureInRelease("clubs") ? <FadeSlideIn delay={STAGGER_MS * 2}>
          <NavRow
            icon={selectedClub ? "people" : "people-outline"}
            tint={selectedClub ? palette.pulseGreen : colors.primary}
            title={selectedClub ? selectedClub.name : "Choose your club"}
            subtitle={
              selectedClub
                ? `Your contribution ${myRanked?.userContribution ?? 0}`
                : "Choose your colours"
            }
            onPress={() => go("/clubs")}
          />
        </FadeSlideIn> : null}

        <NavGroup title="Explore">
          <NavRow plain
            icon="flash-outline"
            title="Warmups"
            subtitle="Short indoor sessions that keep your streak alive"
            onPress={() => go("/quests")}
          />
          <NavRow plain
            icon="map-outline"
            title="My map"
            subtitle="Your routes and closed loops"
            onPress={() => go("/territory/map")}
          />
          <NavRow plain
            icon="shield-checkmark-outline"
            title="Route passport"
            subtitle={
              passport.reviewedRouteCount > 0
                ? `${passport.readinessLabel} · ${passport.reviewedRouteCount} route${passport.reviewedRouteCount === 1 ? "" : "s"}`
                : "Your first route becomes your first page"
            }
            onPress={() => go("/route/passport")}
          />
          <NavRow plain
            icon="git-branch-outline"
            title="Saved routes"
            subtitle={
              routeTrustHistory.length > 0
                ? `${routeTrustHistory.length} route${routeTrustHistory.length === 1 ? "" : "s"} · summaries only`
                : "No saved routes yet · review only, no raw GPS"
            }
            onPress={() => go("/route/review-history")}
          />
          {isFeatureInRelease("competition") ? <NavRow plain
            icon="trending-up-outline"
            title="District Mastery"
            subtitle="Build your district progress"
            onPress={() => go("/district-mastery")}
          /> : null}
        </NavGroup>

        {/* Territory & clubs */}
        {isFeatureInRelease("clubs") || isFeatureInRelease("competition") ? <NavGroup title="Map & clubs">
          {isFeatureInRelease("competition") ? <NavRow plain
            icon="business-outline"
            title="City Districts"
            subtitle={
              city.hasZones
                ? `${city.controlledDistricts}/${city.activeDistricts} districts progressing`
                : "Explore more ground"
            }
            onPress={() => go("/city-districts")}
          /> : null}
          {isFeatureInRelease("clubs") ? <NavRow plain
            icon="flag-outline"
            title="Club Territory"
            subtitle="Your club’s ground · Preview"
            onPress={() => go("/club-territory")}
          /> : null}
          {isFeatureInRelease("clubs") ? <NavRow plain
            icon="rocket-outline"
            title="Crew Missions"
            subtitle="Your weekly objectives"
            onPress={() => go("/crew-missions")}
          /> : null}
        </NavGroup> : null}

        {/* Account & network */}
        <NavGroup title="Settings">
          <NavRow plain
            icon="person-circle-outline"
            title="Account"
            subtitle={identity.signedIn ? "Signed in · Account security" : "Sign in when you’re ready"}
            onPress={() => go("/account")}
          />
          {isFeatureInRelease("wallets") ? <NavRow plain
            icon="cube-outline"
            title="Technical info"
            subtitle="App and connection details"
            onPress={() => go("/settings/technical")}
          /> : null}
          <NavRow plain icon="help-circle-outline" title="Help" subtitle="Quick guides" onPress={() => go("/help")} />
          <NavRow plain icon="mail-outline" title="Contact support" subtitle={SUPPORT_EMAIL} onPress={contactSupport} />
          <NavRow plain icon="document-text-outline" title="Legal" subtitle="Terms of Use · Privacy Policy" onPress={() => go("/legal")} />
          <NavRow plain icon="walk-outline" title="How MovenRun works" subtitle="Replay the practice loop" onPress={() => {
            if (replayGuard.tryAcquire()) go("/opening?source=replay");
          }} />
        </NavGroup>

        {/* Beta & Preview — fictional/technical previews live here */}
        {isFeatureInRelease("deeds") ? <NavGroup title="Discover">
          <NavRow icon="shapes-outline" tint={palette.deedViolet} title="Deeds" subtitle="Explore the collection preview" onPress={() => go("/deed-showroom")} />
        </NavGroup> : null}

        {/* Recent activity */}
        <View style={styles.recent}>
        <SectionHeader title="Recent activity" trailing={history.length ? `${history.length}` : undefined} />
        {history.length === 0 ? (
          <EmptyState
            icon="walk-outline"
            title="No moves yet"
            message="Your first move earns XP and starts your daily streak."
            actionLabel="Start Move"
            onAction={() => go("/move")}
          />
        ) : (
          <RowGroup>
            {history.slice(0, 5).map((rec, i) => (
              <View key={`${rec.questId}-${i}`} style={styles.row}>
                <Art name={isMovementSession(rec) ? "shoe" : "bolt"} size={44} />
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{rec.questTitle}</Text>
                  <Text style={styles.rowTime}>{activityTimeLabel(rec.completedAt)}</Text>
                </View>
                <Text style={styles.rowXp}>+{rec.xp} XP</Text>
              </View>
            ))}
          </RowGroup>
        )}
        </View>

        {/* Destructive, so it sits last, apart, in red, and confirms first. */}
        {history.length > 0 ? (
          <Pressable
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Reset progress"
            accessibilityHint="Asks for confirmation, then clears all progress on this phone."
            onPress={onReset}
            style={pressFade(styles.resetLink)}
          >
            <Ionicons name="trash-outline" size={15} color={ink.coral} />
            <Text style={styles.resetText}>Reset progress</Text>
          </Pressable>
        ) : null}

        {APP_VERSION ? <Text style={styles.version}>MovenRun v{APP_VERSION}</Text> : null}
        <PageFoot />
      </ScrollView>
    </Screen>
  );
}

function NavGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <SectionHeader title={title} />
      <RowGroup>{children}</RowGroup>
    </View>
  );
}

function CardHead({ title, note }: { title: string; note: string }) {
  return (
    <View style={styles.cardHead}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardNote}>{note}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0 },
  content: { gap: spacing.xl },
  hero: { borderBottomLeftRadius: radius.xl + 6, borderBottomRightRadius: radius.xl + 6, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.md },
  heroTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.md },
  heroWords: { flex: 1 },
  heroTitle: { ...type.display, color: colors.onNight },
  heroNote: { ...type.body, color: colors.onNightDim },
  accountPill: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: palette.nightLift, borderRadius: radius.md, paddingHorizontal: spacing.md },
  accountText: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.onNight },
  heroLand: { alignSelf: "center", marginTop: -28, marginBottom: -14 },
  levelRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  levelWords: { flex: 1, gap: 6 },
  levelTitle: { ...type.heading, color: colors.onNight },
  levelNote: { ...type.caption, color: colors.onNightDim },
  cards: { gap: spacing.md, paddingHorizontal: spacing.lg },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, ...shadows.card },
  cardHead: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  cardTitle: { ...type.heading, fontSize: 19, flex: 1 },
  cardNote: { ...type.captionStrong, fontSize: 14, color: colors.primary },
  shelf: { flexDirection: "row", justifyContent: "space-between" },
  season: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  seasonWords: { flex: 1, gap: spacing.sm },
  group: { gap: spacing.md, paddingHorizontal: spacing.lg },
  recent: { gap: spacing.md, paddingHorizontal: spacing.lg },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
  },
  rowText: { flex: 1 },
  rowTitle: { ...type.heading, fontSize: 16 },
  rowTime: { ...type.caption },
  rowXp: { ...type.heading, fontSize: 16, color: ink.gold },
  resetLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    alignSelf: "center",
    minHeight: 44,
    paddingHorizontal: spacing.md,
    marginTop: spacing.md,
  },
  resetText: { ...type.captionStrong, fontSize: 13, color: ink.coral },
  version: { ...type.caption, fontSize: 11.5, color: colors.textFaint, textAlign: "center" },
});
