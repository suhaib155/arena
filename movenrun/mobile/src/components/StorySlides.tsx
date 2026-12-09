import { useState } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, spacing, type } from "@/theme";
import type { IoniconName } from "@/types";

export interface StorySlide {
  key: string;
  kicker: string;
  /** The one big thing on the slide: a number or a short line. */
  big: string;
  caption?: string;
  icon: IoniconName;
  /** Solid slide colour (an `ink` value, so white text stays readable). */
  bg: string;
  /** Soft blob colour in the corner. */
  blob: string;
}

/**
 * Story-style recap slides from the reels: full-width solid colour cards with
 * one big number each, swiped sideways, with page dots under them.
 */
export function StorySlides({ slides }: { slides: readonly StorySlide[] }) {
  const { width } = useWindowDimensions();
  /* The slide is as wide as the space this component actually gets, so the
     snap points line up whatever padding the screen adds around it. */
  const [boxW, setBoxW] = useState(0);
  const slideW = Math.max(240, boxW || width - spacing.lg * 2);
  const [index, setIndex] = useState(0);

  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(e.nativeEvent.contentOffset.x / (slideW + spacing.md));
    setIndex(Math.max(0, Math.min(slides.length - 1, next)));
  };

  return (
    <View style={styles.root} onLayout={(e) => setBoxW(Math.round(e.nativeEvent.layout.width))}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={slideW + spacing.md}
        snapToAlignment="start"
        onMomentumScrollEnd={onEnd}
        contentContainerStyle={styles.track}
      >
        {slides.map((s, i) => (
          <View
            key={s.key}
            style={[styles.slide, { width: slideW, backgroundColor: s.bg }]}
            accessible
            accessibilityLabel={`${i + 1} of ${slides.length}. ${s.kicker}. ${s.big}${s.caption ? `. ${s.caption}` : ""}`}
          >
            <View style={[styles.blob, { backgroundColor: s.blob }]} />
            <View style={[styles.blobSmall, { backgroundColor: s.blob }]} />
            <View style={styles.top}>
              <Text style={styles.kicker}>{s.kicker}</Text>
              <Ionicons name={s.icon} size={22} color={colors.surface} />
            </View>
            <Text style={[styles.big, s.big.length > 8 && styles.bigText]} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.6}>
              {s.big}
            </Text>
            {s.caption ? <Text style={styles.caption}>{s.caption}</Text> : null}
          </View>
        ))}
      </ScrollView>
      <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {slides.map((s, i) => (
          <View key={s.key} style={[styles.dot, i === index && styles.dotOn]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  track: { gap: spacing.md },
  slide: {
    minHeight: 300,
    borderRadius: radius.xl,
    padding: spacing.xl,
    justifyContent: "space-between",
    overflow: "hidden",
  },
  blob: { position: "absolute", right: -70, top: -70, width: 220, height: 220, borderRadius: 110, opacity: 0.2 },
  blobSmall: { position: "absolute", left: -40, bottom: -50, width: 140, height: 140, borderRadius: 70, opacity: 0.15 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  kicker: { ...type.label, fontSize: 12, color: colors.surface },
  big: { ...type.stat, fontSize: 72, lineHeight: 80, letterSpacing: -2.5, color: colors.surface },
  bigText: { ...type.display, fontSize: 32, lineHeight: 38, color: colors.surface },
  caption: { ...type.body, fontSize: 16, lineHeight: 22, color: colors.surface },
  dots: { flexDirection: "row", justifyContent: "center", gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.border },
  dotOn: { width: 20, backgroundColor: colors.text },
});
