import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Art } from "./Art";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { ChoiceChip } from "./ChoiceChip";
import { LegalLinks } from "./LegalAcceptance";
import { useEducation } from "@/hooks/useEducation";
import { education } from "@/services/education";
import { FIRST_NOTICE, MINIMUM_AGE, underAgeNotice } from "@/lib/legalConsent";
import { colors, radius, shadows, spacing, tints, type } from "@/theme";

type AgeAnswer = "of-age" | "under-age";

/**
 * Asked once, on the first tap that would start the game: a short notice, one
 * neutral age question and one button that is the agreement itself. The
 * accepted version and the time are kept on this phone; a signed-in account
 * gets its own record on the server later (`app/consent.tsx`).
 */
export function ConsentSheet({ visible, onClose, onAgreed }: {
  visible: boolean;
  onClose(): void;
  onAgreed(): void;
}) {
  const state = useEducation();
  const [age, setAge] = useState<AgeAnswer | null>(null);

  const agree = async () => {
    if (age !== "of-age" || state.busy) return;
    if (await education.acknowledge(true)) onAgreed();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} closeLabel="Close without agreeing">
      <Text style={styles.title} accessibilityRole="header">Before you start</Text>
      <View style={styles.notice}>
        {FIRST_NOTICE.map((line) => (
          <View key={line.text} style={styles.line}>
            <Art name={line.art} size={44} />
            <Text style={styles.lineText}>{line.text}</Text>
          </View>
        ))}
      </View>

      <View style={styles.block} accessibilityRole="radiogroup">
        <Text style={styles.question}>How old are you?</Text>
        <View style={styles.ages}>
          <ChoiceChip label={`${MINIMUM_AGE} or older`} selected={age === "of-age"} onPress={() => setAge("of-age")} />
          <ChoiceChip label={`Under ${MINIMUM_AGE}`} selected={age === "under-age"} onPress={() => setAge("under-age")} />
        </View>
        {age === "under-age" ? (
          <Text style={styles.stop} accessibilityLiveRegion="polite">{underAgeNotice()}</Text>
        ) : null}
      </View>

      <View style={styles.block}>
        <Text style={styles.agreement}>
          Tapping “Agree and continue” means you accept the Terms of Use and have read the Privacy Policy.
        </Text>
        {/* The sheet covers whatever is pushed under it, so it closes first. */}
        <LegalLinks onOpen={onClose} />
        {state.failed ? <Text accessibilityLiveRegion="polite" style={styles.stop}>Couldn’t save your choice. Please try again.</Text> : null}
        <Button label="Agree and continue" disabled={age !== "of-age" || !state.hydrated} loading={state.busy} onPress={() => { void agree(); }} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: { ...type.display, fontSize: 32, lineHeight: 36 },
  notice: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.md, ...shadows.card },
  line: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  lineText: { ...type.body, flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
  block: { gap: spacing.md },
  question: { ...type.heading, fontSize: 19 },
  ages: { flexDirection: "row", gap: spacing.md },
  stop: { ...type.captionStrong, color: colors.text, backgroundColor: tints.gold, borderRadius: radius.md, padding: spacing.md },
  agreement: { ...type.caption },
});
