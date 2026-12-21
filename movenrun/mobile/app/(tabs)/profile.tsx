import { useMemo, useRef } from "react";
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import { useRouter, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { SectionHeader } from "@/components/SectionHeader";
import { NavRow } from "@/components/NavRow";
import { EmptyState } from "@/components/EmptyState";
import { RoutePath } from "@/components/RoutePath";
import { LoopMark } from "@/components/LoopMark";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { Button } from "@/components/Button";
import { GameBadge } from "@/components/GameBadge";
import { avatar, colors, iconTile, ink, palette, pressFade, radius, shadows, softTint, spacing, type } from "@/theme";
import { useGameStore } from "@/store/useGameStore";
import { useAuthStore } from "@/store/useAuthStore";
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
import { isFeatureInRelease } from "@/lib/releaseScope";

/** Public support inbox. Shown in Settings so help is one tap away. */
const SUPPORT_EMAIL = "info@movenrun.xyz";

/** The installed app version, for support conversations. */
const APP_VERSION = Constants.expoConfig?.version ?? null;

export default function ProfileScreen() {
  const router = useRouter();
  // Rapid taps on "How MovenRun works" must push exactly one intro screen.
  // Replaying is read-only: it never changes persisted first-run state.
  const replayGuard = useRef(createTapGuard(1200)).current;

  const totalXp = useGameStore((s) => s.totalXp);
  const streak = useGameStore((s) => s.streak);
  const questsCompleted = useGameStore((s) => s.questsCompleted);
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
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {/* Title, then who this is and how far they have come. */}
        <FadeSlideIn>
          <Text style={styles.screenTitle} accessibilityRole="header">Profile</Text>
        </FadeSlideIn>

        <FadeSlideIn delay={STAGGER_MS}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${identity.statusLabel}, level ${level.level}. ${identity.primaryActionLabel}`}
            onPress={() => go("/account")}
            style={pressFade(styles.idCard)}
          >
            <View style={styles.idMark}>
              <LoopMark size={40} color={palette.forest} coreColor={palette.progressGreen} />
            </View>
            <View style={styles.idText}>
              <Text style={styles.idName}>{identity.signedIn ? "Your account" : "Local profile"}</Text>
              <Text style={styles.idLevel}>Level {level.level} · {totalXp} XP</Text>
              <Text style={styles.idAction}>{identity.primaryActionLabel}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textDim} />
          </Pressable>
        </FadeSlideIn>

        <FadeSlideIn delay={STAGGER_MS * 2}>
          <View style={styles.statStrip}>
            <ProfileStat value={history.length} label="Activities" />
            <View style={styles.statDivider} />
            <ProfileStat value={collections.unlocked} label="Stamps" />
            <View style={styles.statDivider} />
            <ProfileStat value={streak} label="Day streak" />
          </View>
        </FadeSlideIn>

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

        {/* Progress */}
        <NavGroup title="Progress">
          <NavRow
            icon="flash-outline"
            title="Warmup Quests"
            subtitle="Short indoor sessions · keeps your streak alive"
            onPress={() => go("/quests")}
          />
          <NavRow
            icon="ribbon-outline"
            title="Season Objectives"
            subtitle={`${seasonObjectives.completed}/${seasonObjectives.total} complete`}
            trailing={`${seasonObjectives.progressPct}%`}
            onPress={() => go("/season-objectives")}
          />
          <NavRow
            icon="bar-chart-outline"
            title="Weekly Recap"
            subtitle={recap.hasActivity ? `${recap.weekLabel} · ${recap.momentumLabel}` : "Your week starts with a move"}
            onPress={() => go("/weekly-recap")}
          />
          <NavRow
            icon="medal-outline"
            title="Collections"
            subtitle={`${collections.unlocked}/${collections.total} badges unlocked`}
            onPress={() => go("/collections")}
          />
          {isFeatureInRelease("competition") ? <NavRow
            icon="trending-up-outline"
            title="District Mastery"
            subtitle="Build your district progress"
            onPress={() => go("/district-mastery")}
          /> : null}
        </NavGroup>

        {/* Signal & routes */}
        <NavGroup title="Your journey">
          <NavRow
            icon="shield-half-outline"
            title="Route Passport"
            subtitle={
              passport.reviewedRouteCount > 0
                ? `${passport.readinessLabel} · ${passport.reviewedRouteCount} route${passport.reviewedRouteCount === 1 ? "" : "s"}`
                : "Your first route becomes your first stamp"
            }
            onPress={() => go("/route/passport")}
          />
          <NavRow
            icon="list-outline"
            title="Route Review History"
            subtitle={
              routeTrustHistory.length > 0
                ? `${routeTrustHistory.length} route${routeTrustHistory.length === 1 ? "" : "s"} · summaries only`
                : "No saved routes yet · review only, no raw GPS"
            }
            onPress={() => go("/route/review-history")}
          />
        </NavGroup>

        {/* Territory & clubs */}
        <NavGroup title={isFeatureInRelease("clubs") ? "Map & clubs" : "Your map"}>
          <NavRow
            icon="map-outline"
            title="My map"
            subtitle="Your routes and closed loops"
            onPress={() => go("/territory/map")}
          />
          {isFeatureInRelease("competition") ? <NavRow
            icon="business-outline"
            title="City Districts"
            subtitle={
              city.hasZones
                ? `${city.controlledDistricts}/${city.activeDistricts} districts progressing`
                : "Explore more ground"
            }
            onPress={() => go("/city-districts")}
          /> : null}
          {isFeatureInRelease("clubs") ? <NavRow
            icon="flag-outline"
            title="Club Territory"
            subtitle="Your club’s ground · Preview"
            onPress={() => go("/club-territory")}
          /> : null}
          {isFeatureInRelease("clubs") ? <NavRow
            icon="rocket-outline"
            title="Crew Missions"
            subtitle="Your weekly objectives"
            onPress={() => go("/crew-missions")}
          /> : null}
        </NavGroup>

        {/* Account & network */}
        <NavGroup title="Settings">
          <NavRow
            icon="person-circle-outline"
            title="Account"
            subtitle={identity.signedIn ? "Signed in · Account security" : "Sign in when you’re ready"}
            onPress={() => go("/account")}
          />
          {isFeatureInRelease("wallets") ? <NavRow
            icon="cube-outline"
            title="Technical info"
            subtitle="App and connection details"
            onPress={() => go("/settings/technical")}
          /> : null}
          <NavRow icon="help-circle-outline" title="Help" subtitle="Quick guides" onPress={() => go("/help")} />
          <NavRow icon="mail-outline" title="Contact support" subtitle={SUPPORT_EMAIL} onPress={contactSupport} />
          <NavRow icon="document-text-outline" title="Legal" subtitle="Terms of Use · Privacy Policy" onPress={() => go("/legal")} />
        </NavGroup>

        {/* Beta & Preview — fictional/technical previews live here */}
        {isFeatureInRelease("deeds") ? <NavGroup title="Discover">
          <NavRow icon="shapes-outline" tint={palette.deedViolet} title="Deeds" subtitle="Explore the collection preview" onPress={() => go("/deed-showroom")} />
        </NavGroup> : null}

        {/* Recent activity */}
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
          <View style={styles.list}>
            {history.slice(0, 8).map((rec, i) => (
              <View key={`${rec.questId}-${i}`} style={styles.row}>
                <View style={styles.rowIcon}>
                  <Ionicons name="checkmark" size={15} color={palette.pulseGreen} />
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{rec.questTitle}</Text>
                  <Text style={styles.rowTime}>{activityTimeLabel(rec.completedAt)}</Text>
                </View>
                <Text style={styles.rowXp}>+{rec.xp} XP</Text>
              </View>
            ))}
          </View>
        )}

        {/* Account & security + support */}
        <Button
          label={identity.primaryActionLabel}
          icon="person-circle-outline"
          variant="secondary"
          onPress={() => go("/account")}
        />

        <Pressable
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Replay the MovenRun introduction"
          onPress={() => {
            if (!replayGuard.tryAcquire()) return;
            tapFeedback();
            router.push("/opening?source=replay");
          }}
          style={pressFade(styles.replayLink)}
        >
          <Text style={styles.replayText}>How MovenRun works</Text>
        </Pressable>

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
      </ScrollView>
    </Screen>
  );
}

function ProfileStat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${value} ${label}`}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function NavGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <SectionHeader title={title} />
      <View style={styles.groupList}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Extra bottom padding clears the floating tab bar.
  content: { paddingTop: spacing.lg, paddingBottom: 120, gap: spacing.lg },
  screenTitle: { ...type.title, fontSize: 30, lineHeight: 38 },
  idCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 96,
    backgroundColor: palette.mint,
    borderRadius: radius.xl,
    padding: spacing.lg,
  },
  idMark: { ...iconTile(64), backgroundColor: colors.surface },
  idText: { flex: 1, gap: 2 },
  idName: { ...type.title, fontSize: 22, lineHeight: 28 },
  idLevel: { ...type.captionStrong, fontSize: 14, color: palette.forest },
  idAction: { ...type.captionStrong, fontSize: 13.5, color: colors.primary, marginTop: 2 },
  statStrip: {
    flexDirection: "row",
    alignItems: "stretch",
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  stat: { flex: 1, gap: spacing.xs, paddingHorizontal: spacing.xs },
  statDivider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  statLabel: { ...type.caption, fontSize: 13 },
  statValue: { ...type.heading, fontSize: 26, lineHeight: 32, color: colors.text },
  hero: {
    alignItems: "stretch",
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xl,
    ...shadows.float,
  },
  avatarRing: { ...avatar(88), borderWidth: 3, borderColor: palette.forest, marginBottom: spacing.sm },
  avatar: { ...avatar(72), backgroundColor: colors.primaryDim },
  name: { ...type.title, fontSize: 24 },
  subtitle: { ...type.caption, fontSize: 14 },
  pillRow: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap", justifyContent: "center", marginTop: spacing.xs },
  heroBar: { alignSelf: "stretch", marginTop: spacing.md },
  statsRow: { flexDirection: "row", gap: spacing.md },
  moveCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    ...shadows.card,
  },
  moveIcon: { ...iconTile(40), backgroundColor: softTint(palette.moveGold) },
  moveText: { flex: 1, gap: 2 },
  moveValue: { ...type.heading, fontSize: 16 },
  moveNote: { ...type.caption, fontSize: 12, lineHeight: 16 },
  group: { gap: spacing.sm },
  groupList: { gap: spacing.sm },
  list: { gap: spacing.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadows.card,
  },
  rowIcon: { ...iconTile(30), backgroundColor: softTint(palette.pulseGreen) },
  rowText: { flex: 1 },
  rowTitle: { ...type.heading, fontSize: 14.5 },
  rowTime: { ...type.caption, fontSize: 12, color: colors.textFaint },
  rowXp: { ...type.mono, fontSize: 13, color: ink.gold, fontWeight: "700" },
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
  replayLink: { marginTop: spacing.lg, alignSelf: "center", paddingVertical: spacing.xs },
  replayText: { ...type.captionStrong, fontSize: 12.5, color: colors.primary },
});
