import { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { Art } from "@/components/Art";
import { Button } from "@/components/Button";
import { ProgressRing } from "@/components/ProgressRing";
import { successFeedback, tapFeedback } from "@/lib/haptics";
import { NEW_PLACE, placeAtRisk, placeLabel, placeLook, skipDay, visitPlace } from "@/lib/mapGuide";
import { colors, palette, radius, spacing, type } from "@/theme";
import { SCENE_RATIO } from "./ReadGame";
import type { GameProps } from "./types";

/** From bare to bright, by `placeLook`. */
const LOOKS = [
  require("../../../assets/art/guide/keep-0.webp"),
  require("../../../assets/art/guide/keep-1.webp"),
  require("../../../assets/art/guide/keep-2.webp"),
  require("../../../assets/art/loop/loop-26.webp"),
];

/** A practice place that fades by the day and comes back with a visit, by the
 *  same numbers a real place uses. */
export function KeepGame({ size, onPlayed }: GameProps) {
  const [place, setPlace] = useState(NEW_PLACE);
  const height = size * SCENE_RATIO;
  const risk = placeAtRisk(place);
  const look = placeLook(place);

  const skip = () => { tapFeedback(); setPlace(skipDay(place)); };
  const visit = () => {
    const next = visitPlace(place);
    setPlace(next);
    if (next.saved && !place.saved) {
      successFeedback();
      onPlayed();
    } else tapFeedback();
  };

  return (
    <>
      <View style={{ width: size, height }}>
        {LOOKS.map((source, i) => (
          <Image key={i} source={source} style={[styles.look, { width: size, height, opacity: i === look ? 1 : 0 }]} fadeDuration={0} />
        ))}
      </View>
      <View style={styles.meter} accessible accessibilityLiveRegion="polite" accessibilityLabel={`Day ${place.day}. Defense ${place.defense} percent. ${placeLabel(place)}`}>
        <ProgressRing progress={place.defense / 100} size={62} stroke={8} track={palette.nightDeep} fill={risk ? palette.heatCoral : palette.progressGreen} face={palette.night}>
          <Art name="shield" size={34} />
        </ProgressRing>
        <View style={styles.words}>
          <Text style={styles.value}>{place.defense}% <Text style={styles.unit}>defense</Text></Text>
          <Text style={styles.day}>{place.day === 0 ? "The day you won it" : `Day ${place.day}`}</Text>
        </View>
        <View style={[styles.state, { backgroundColor: risk ? palette.heatCoral : palette.progressGreen }]}>
          <Text style={styles.stateText}>{placeLabel(place)}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <View style={styles.action}><Button label="Skip a day" variant="secondary" onPress={skip} disabled={place.defense <= 0} /></View>
        <View style={styles.action}><Button label="Visit" variant="secondary" icon="walk" onPress={visit} disabled={place.defense >= 100} /></View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  look: { position: "absolute", left: 0, top: 0 },
  meter: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: palette.nightLift },
  words: { flex: 1 },
  value: { ...type.number, fontSize: 24, lineHeight: 28, color: colors.onNight },
  unit: { ...type.body, color: colors.onNightDim },
  day: { ...type.caption, color: colors.onNightDim },
  state: { borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 6 },
  stateText: { ...type.captionStrong, color: colors.onAction },
  actions: { alignSelf: "stretch", flexDirection: "row", gap: spacing.md },
  action: { flex: 1 },
});
