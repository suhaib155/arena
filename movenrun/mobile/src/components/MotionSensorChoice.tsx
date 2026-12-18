import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Card } from "@/components/Card";
import { useAuthStore } from "@/store/useAuthStore";
import { motionEnabledFrom, setAccountMotionChoice } from "@/lib/motionChoice";
import { askMotionAccessOnce } from "@/services/stepCounter";
import { stripMotionFromPendingQueue } from "@/services/verificationQueue";
import { MOTION_SENSOR_EXPLAINER, consentErrorMessage } from "@/lib/legalConsent";
import { IdentityApiError } from "@/services/identityApi";
import { colors, pressFade, spacing, type } from "@/theme";

/**
 * The optional motion sensor choice, switchable both ways at any time. Taking
 * it back must be as easy as giving it (DPDP Act 2023, s.6(4)). Shows nothing
 * until the server has a terms acceptance for this account.
 */
export function MotionSensorChoice() {
  const client = useAuthStore((s) => s.client);
  const signedIn = useAuthStore((s) => s.status === "signedIn");
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    if (!client || !signedIn) { setEnabled(null); return; }
    let cancelled = false;
    client.getLegalConsent().then(
      (state) => { if (!cancelled) setEnabled(state.accepted && state.consent ? state.consent.motionSensors : null); },
      () => { if (!cancelled) setEnabled(null); }
    );
    return () => { cancelled = true; };
  }, [client, signedIn]);

  if (enabled === null || !client) return null;

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    setErrorCode(null);
    try {
      const state = await client.setMotionSensorConsent(!enabled);
      const nowOn = motionEnabledFrom(state);
      setEnabled(state.consent ? state.consent.motionSensors : !enabled);
      /* The phone follows the account at once: a running session stops
         counting, and routes waiting to be sent lose their step count. A yes
         asks for the phone's motion access here, because the player just
         chose it, and nowhere else. */
      setAccountMotionChoice(useAuthStore.getState().user?.id ?? null, nowOn);
      if (nowOn) void askMotionAccessOnce(true);
      else void stripMotionFromPendingQueue();
    } catch (err) {
      setErrorCode(err instanceof IdentityApiError ? err.code : "request_failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: enabled, disabled: busy }}
        accessibilityLabel="Allow motion sensors"
        disabled={busy}
        onPress={() => void toggle()}
        style={pressFade(styles.row)}
      >
        <Ionicons name={enabled ? "checkbox" : "square-outline"} size={24} color={colors.primary} />
        <Text style={styles.label}>Allow motion sensors</Text>
      </Pressable>
      <Text style={styles.detail}>{MOTION_SENSOR_EXPLAINER}</Text>
      {errorCode ? <Text accessibilityLiveRegion="polite" style={styles.error}>{consentErrorMessage(errorCode)}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  label: { ...type.body, flex: 1 },
  detail: { ...type.caption, color: colors.textDim },
  error: { ...type.caption, color: colors.danger },
});
