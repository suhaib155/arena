import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { colors, fonts, pressFade, spacing, type } from "@/theme";

/** The two documents, one tap away wherever agreement is asked or mentioned. */
export function LegalLinks({ onOpen, onNight = false }: {
  /** Runs before a document opens, for a sheet that has to get out of the way. */
  onOpen?: () => void;
  onNight?: boolean;
}) {
  const router = useRouter();
  const ink = onNight ? { color: colors.onNightDim } : null;
  return <View style={styles.links}>
    <Pressable accessibilityRole="link" onPress={() => { onOpen?.(); router.push({ pathname: "/legal", params: { kind: "terms" } }); }} style={pressFade(styles.link)}>
      <Text style={[styles.linkText, ink]}>Terms of Use</Text>
    </Pressable>
    <Pressable accessibilityRole="link" onPress={() => { onOpen?.(); router.push({ pathname: "/legal", params: { kind: "privacy" } }); }} style={pressFade(styles.link)}>
      <Text style={[styles.linkText, ink]}>Privacy Policy</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  links: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xl },
  link: { minHeight: 44, justifyContent: "center" },
  linkText: { ...type.caption, fontFamily: fonts.bold, fontSize: 14, color: colors.primary, textDecorationLine: "underline" },
});
