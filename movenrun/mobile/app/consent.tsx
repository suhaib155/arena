/**
 * One time terms and privacy consent for a signed-in player.
 *
 * Opened by `useLegalConsentGate` when the server has no acceptance of this
 * app's terms version for the account: once for a new account, and once more
 * after the terms change. A short notice on its own screen, two required boxes
 * the player ticks themselves (terms and privacy, 18 or older) and one
 * optional choice (motion sensors), with the full documents one tap away.
 * Saying no is always possible: "Not now" signs out and play continues as a
 * guest on this device.
 */
import { useCallback, useEffect, useState } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { LegalLinks } from "@/components/LegalAcceptance";
import { useAuthStore } from "@/store/useAuthStore";
import { motionEnabledFrom, setAccountMotionChoice } from "@/lib/motionChoice";
import { askMotionAccessOnce } from "@/services/stepCounter";
import { education } from "@/services/education";
import { IdentityApiError } from "@/services/identityApi";
import {
  AGE_CONFIRMATION_LABEL,
  CONSENT_SUMMARY,
  EMPTY_CONSENT_CHOICES,
  MOTION_SENSOR_EXPLAINER,
  TERMS_CONFIRMATION_LABEL,
  consentErrorMessage,
  consentRequestBody,
  type ConsentChoices,
} from "@/lib/legalConsent";
import { LEGAL_VERSION } from "@/lib/education";
import { colors, pressFade, spacing, type } from "@/theme";

function ConsentBox({ checked, label, onToggle, disabled }: {
  checked: boolean; label: string; onToggle: () => void; disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled: Boolean(disabled) }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onToggle}
      style={pressFade(styles.checkbox)}
    >
      <Ionicons name={checked ? "checkbox" : "square-outline"} size={24} color={colors.primary} />
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

export default function ConsentScreen() {
  const router = useRouter();
  const client = useAuthStore((s) => s.client);
  const signOut = useAuthStore((s) => s.signOut);
  const [choices, setChoices] = useState<ConsentChoices>({ ...EMPTY_CONSENT_CHOICES });
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const body = consentRequestBody(choices);

  // The hardware back button does not skip the question; "Not now" is the way out.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, []);

  const toggle = useCallback((key: keyof ConsentChoices) => {
    setErrorCode(null);
    setChoices((c) => ({ ...c, [key]: !c[key] }));
  }, []);

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  }, [router]);

  const accept = async () => {
    if (!body || !client || busy) return;
    setBusy(true);
    setErrorCode(null);
    try {
      const state = await client.acceptLegalConsent(body);
      void education.acknowledge(true).catch(() => {});
      /* The motion choice made here takes effect now. Only a yes asks the
         phone for motion access, and only because the player just chose it. */
      const userId = useAuthStore.getState().user?.id ?? null;
      const motionOn = motionEnabledFrom(state);
      setAccountMotionChoice(userId, motionOn);
      if (motionOn) void askMotionAccessOnce(true);
      leave();
    } catch (err) {
      setErrorCode(err instanceof IdentityApiError ? err.code : "request_failed");
    } finally {
      setBusy(false);
    }
  };

  const notNow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await signOut();
    } finally {
      setBusy(false);
      router.replace("/(tabs)");
    }
  };

  return (
    <Screen>
      <ScreenHeader title="Before you continue" action="dismiss" actionLabel="Not now, sign out" onAction={() => void notNow()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.intro}>We have updated our Terms of Use and Privacy Policy. Here is what matters most:</Text>
        <Card>
          <View style={styles.list}>
            {CONSENT_SUMMARY.map((line) => (
              <Text key={line} style={styles.body}>• {line}</Text>
            ))}
          </View>
        </Card>
        <LegalLinks />

        <View style={styles.group}>
          <ConsentBox checked={choices.termsAndPrivacy} label={TERMS_CONFIRMATION_LABEL} onToggle={() => toggle("termsAndPrivacy")} disabled={busy} />
          <ConsentBox checked={choices.ageConfirmed} label={AGE_CONFIRMATION_LABEL} onToggle={() => toggle("ageConfirmed")} disabled={busy} />
        </View>

        <Card>
          <ConsentBox checked={choices.motionSensors} label="Allow motion sensors (optional)" onToggle={() => toggle("motionSensors")} disabled={busy} />
          <Text style={styles.detail}>{MOTION_SENSOR_EXPLAINER}</Text>
        </Card>

        {errorCode ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>{consentErrorMessage(errorCode)}</Text>
        ) : null}

        <Button label="Agree and continue" onPress={() => void accept()} disabled={!body || !client} loading={busy} />
        <Button label="Not now, sign out" variant="ghost" onPress={() => void notNow()} disabled={busy} />
        <Text style={styles.detail}>
          Accounts are for people 18 or older. Without an account you can keep playing on this device. Version {LEGAL_VERSION}.
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingVertical: spacing.lg, paddingBottom: spacing.xxl },
  intro: { ...type.body },
  list: { gap: spacing.sm },
  body: { ...type.body },
  group: { gap: spacing.xs },
  checkbox: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  label: { ...type.body, flex: 1 },
  detail: { ...type.caption, color: colors.textDim },
  error: { ...type.caption, color: colors.danger },
});
