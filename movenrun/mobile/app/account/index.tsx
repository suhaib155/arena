/**
 * Account hub — sign in, or see the state of an existing MovenRun account.
 *
 * Sign-in is the shared {@link SignInOptions} (Google or wallet); this screen
 * never re-implements it and never builds its own API client (the app-level
 * bootstrap constructs the single client into the auth store). When no backend
 * is configured it says so plainly instead of faking a login.
 *
 * Privacy rules enforced here: no internal user id, no raw session id, no
 * token, and no wallet address is rendered — the account summary describes
 * wallet *state* in words. Address-level detail lives on the dedicated wallet
 * screen, which the user opens deliberately.
 */
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { NavRow } from "@/components/NavRow";
import { Art } from "@/components/Art";
import { PageFoot } from "@/components/PageFoot";
import { PageHero } from "@/components/PageHero";
import { RowGroup } from "@/components/RowGroup";
import { StatStrip } from "@/components/StatStrip";
import { LegalLinks } from "@/components/LegalAcceptance";
import { SignInOptions } from "@/components/SignInOptions";
import { SectionHeader } from "@/components/SectionHeader";
import { Badge } from "@/components/Badge";
import { colors, palette, radius, shadows, spacing, type } from "@/theme";
import type { ArtName } from "@/lib/art";
import { countMovementSessions } from "@/lib/sessionQuest";
import { useAuthStore } from "@/store/useAuthStore";
import { useGameStore } from "@/store/useGameStore";
import { isBackendConfigured } from "@/services/identityApi";
import { authErrorMessage } from "@/lib/emailAuth";
import { isAuthBusy } from "@/lib/authLifecycle";
import { walletTypeLabel } from "@/lib/walletPresentation";
import { isFeatureInRelease } from "@/lib/releaseScope";
import { MovementApiClient } from "@/services/movementApi";
import { summarizeAccountHistory } from "@/lib/accountHistory";

export default function AccountScreen() {
  const router = useRouter();
  const status = useAuthStore((s) => s.status);
  const operation = useAuthStore((s) => s.operation);
  const user = useAuthStore((s) => s.user);
  const wallets = useAuthStore((s) => s.wallets);
  const authErrorCode = useAuthStore((s) => s.authErrorCode);
  const restoreErrorCode = useAuthStore((s) => s.restoreErrorCode);
  const retryRestore = useAuthStore((s) => s.retryRestore);
  const markSignedIn = useGameStore((s) => s.markSignedIn);
  const client = useAuthStore((s) => s.client);
  const [historyLabel, setHistoryLabel] = useState<string | null>(null);

  const backendConfigured = isBackendConfigured();
  const busy = isAuthBusy(operation);
  const activeWallet = wallets.find((w) => w.isActive) ?? null;
  const walletsInRelease = isFeatureInRelease("wallets");

  /* Signing in later (from Account rather than first run) keeps local progress
     and records the confirmed mode. `markSignedIn` never demotes a user who has
     already finished first run. */
  useEffect(() => {
    if (status === "signedIn") markSignedIn();
  }, [status, markSignedIn]);

  /* What the account already holds on the server. Shown after a reinstall or
     on a new phone, where local XP starts over but verified sessions do not.
     A failed read shows nothing rather than a misleading zero. */
  useEffect(() => {
    if (status !== "signedIn" || !client) {
      setHistoryLabel(null);
      return;
    }
    let live = true;
    new MovementApiClient(client.transport)
      .list()
      .then((items) => { if (live) setHistoryLabel(summarizeAccountHistory(items).label); })
      .catch(() => { if (live) setHistoryLabel(null); });
    return () => { live = false; };
  }, [status, client]);

  if (status === "signedIn" && user) {
    return (
      <Screen edgeTop={false} edgeBottom={false} nightTop style={styles.page}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <PageHero title="Account" headline="You're signed in." detail="Your verified moves are safe in your account." art="person">
            <PhoneProgress />
          </PageHero>
          <View style={styles.content}>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>MovenRun identity</Text>
            <Text style={styles.body}>
              {walletsInRelease
                ? "You\u2019re signed in. This is your permanent MovenRun identity \u2014 your wallets and sign-in methods link to it, so switching wallets never moves your progress."
                : "You\u2019re signed in. Your checked moves are saved to this account. Your level, streak and places stay on this phone."}
            </Text>
            {historyLabel ? <Text style={styles.caption}>{historyLabel}</Text> : null}
          </View>

          {walletsInRelease ? <View style={styles.card}>
            <SectionHeader title="Active wallet" trailing="Base Sepolia · testnet" />
            {activeWallet ? (
              <>
                <Badge label={walletTypeLabel(activeWallet.walletType)} color={colors.primary} />
                <Text style={styles.caption}>
                  You control this wallet and MovenRun never holds its keys. Open Manage wallets to
                  see its address.
                </Text>
              </>
            ) : (
              <Text style={styles.caption}>
                Your wallet is being set up. Check the Wallets screen for status.
              </Text>
            )}
          </View> : null}

          {walletsInRelease ? <Button label="Manage wallets" icon="wallet-outline" onPress={() => router.push("/account/wallets")} /> : null}
          <NavRow
            icon="shield-checkmark-outline"
            title="Account security"
            subtitle="Devices, sign out and delete account"
            onPress={() => router.push("/account/security")}
          />
          </View>
          <PageFoot />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen edgeTop={false} edgeBottom={false} nightTop style={styles.page}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <PageHero
          title="Account"
          headline="Keep what you earn."
          detail={!backendConfigured ? "Sign-in is not available in this version. You can keep playing as a guest."
            : status === "restoring" ? "Connecting to your account. You can keep playing meanwhile."
            : "Sign in to save your checked moves to your account. Your level, streak and places stay on this phone."}
          art="person"
        >
          <PhoneProgress />
        </PageHero>
        <View style={styles.content}>
        {backendConfigured ? (
          <View style={styles.card}>
            <SignInOptions />
            {/* Restore Retry is scoped to a failed session RESTORE. Sign-in
                errors stay in the form above, where the user can fix them. */}
            {restoreErrorCode ? (
              <View style={styles.restoreBox} accessibilityLiveRegion="polite">
                <Text style={styles.caption}>{authErrorMessage(restoreErrorCode)}</Text>
                <Button
                  label="Retry"
                  variant="secondary"
                  icon="refresh-outline"
                  disabled={busy}
                  onPress={() => {
                    void retryRestore();
                  }}
                />
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.card} accessibilityLiveRegion="polite">
            <Text style={styles.cardTitle}>You are playing as a guest</Text>
            {GUEST_FACTS.map((fact) => (
              <View key={fact.title} style={styles.fact}>
                <Art name={fact.art} size={52} />
                <View style={styles.factWords}>
                  <Text style={styles.factTitle}>{fact.title}</Text>
                  <Text style={styles.caption}>{fact.text}</Text>
                </View>
              </View>
            ))}
            <Button label="Start Move" icon="walk-outline" onPress={() => router.replace("/move")} />
          </View>
        )}
        <RowGroup>
          <NavRow plain icon="map-outline" title="How MovenRun works" subtitle="Walk a practice loop with your thumb" onPress={() => router.push("/opening?source=replay")} />
          <NavRow plain icon="search-outline" title="Help" subtitle="Quick guides and short answers" onPress={() => router.push("/help")} />
        </RowGroup>
        <LegalLinks />
        </View>
        <PageFoot />
      </ScrollView>
    </Screen>
  );
}

/** What a guest can count on. The last one is the reason an account exists. */
const GUEST_FACTS: readonly { art: ArtName; title: string; text: string }[] = [
  { art: "shoe", title: "Every move counts", text: "You earn XP, streaks and medals without an account." },
  { art: "flag", title: "Your map is yours to grow", text: "Close a loop and the place goes on your map." },
  { art: "phone", title: "Kept on this phone only", text: "Removing the app clears your progress." },
];

/** What this phone holds right now, in the hero of both account states. */
function PhoneProgress() {
  const xp = useGameStore((s) => s.totalXp);
  const moves = useGameStore((s) => countMovementSessions(s.history));
  const places = useGameStore((s) => s.zones.length);
  return (
    <StatStrip
      onNight
      stats={[
        { value: xp.toLocaleString(), label: "XP", tint: palette.sun },
        { value: `${moves}`, label: moves === 1 ? "move" : "moves" },
        { value: `${places}`, label: places === 1 ? "place" : "places" },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0 },
  scroll: { flexGrow: 1, gap: spacing.lg },
  content: { paddingHorizontal: spacing.lg, gap: spacing.lg },
  cardTitle: { ...type.title, fontSize: 21, lineHeight: 26 },
  body: { ...type.body },
  fact: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  factWords: { flex: 1, gap: 1 },
  factTitle: { ...type.heading, fontSize: 17 },
  caption: { ...type.caption, color: colors.textDim },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.card,
  },
  restoreBox: { gap: spacing.md, paddingTop: spacing.xs },
});
