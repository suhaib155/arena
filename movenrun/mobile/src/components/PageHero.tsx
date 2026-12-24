import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Art } from "./Art";
import { NightStatusBar } from "./NightStatusBar";
import { ScreenHeader } from "./ScreenHeader";
import { SkyScene } from "./SkyScene";
import type { ArtName } from "@/lib/art";
import { colors, radius, spacing, type } from "@/theme";

interface PageHeroProps {
  /** Screen name, in the header row. */
  title: string;
  /** The one thing this screen says. */
  headline: string;
  detail?: string;
  /** The object that stands for this screen. */
  art?: ArtName;
  /** Any other picture in the art's place, such as a medal. */
  picture?: ReactNode;
  action?: "back" | "dismiss";
  onAction?: () => void;
  actionLabel?: string;
  /** Progress or figures that belong to the headline. */
  children?: ReactNode;
}

/** The night-sky top of an inner screen: header, headline, one 3D object. The
 *  containing `Screen` gives up its top inset and side padding to it. */
export function PageHero({ title, headline, detail, art, picture, action, onAction, actionLabel, children }: PageHeroProps) {
  const insets = useSafeAreaInsets();
  return (
    <SkyScene time="night" style={[styles.hero, { paddingTop: insets.top }]}>
      <NightStatusBar />
      <ScreenHeader title={title} onNight action={action} onAction={onAction} actionLabel={actionLabel} />
      <View style={styles.row}>
        <View style={styles.copy}>
          <Text style={styles.headline}>{headline}</Text>
          {detail ? <Text style={styles.detail}>{detail}</Text> : null}
        </View>
        {picture ?? (art ? <Art name={art} size={112} /> : null)}
      </View>
      {children}
    </SkyScene>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
    borderBottomLeftRadius: radius.xl + 6,
    borderBottomRightRadius: radius.xl + 6,
  },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.xs },
  copy: { flex: 1, gap: spacing.xs },
  headline: { ...type.display, fontSize: 30, lineHeight: 34, color: colors.onNight },
  detail: { ...type.body, color: colors.onNightDim },
});
