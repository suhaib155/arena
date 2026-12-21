import { useCallback, useEffect, useMemo, useRef } from "react";
import { Animated, BackHandler, Easing, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { LoopMark } from "@/components/LoopMark";
import { canvas, colors, glow, ink, palette, radius, shadows, spacing, tints, type } from "@/theme";
import { useGameStore } from "@/store/useGameStore";
import { clearLastSession } from "@/services/moveSession";
import { successFeedback } from "@/lib/haptics";

const MARK = 120;
/** LoopMark height for MARK (it is 90 % as tall as it is wide). */
const MARK_H = MARK * 0.9;
/** Trail dots placed unevenly round the loop, lit clockwise from the top.
 *  Uneven on purpose: six dots at equal 60 degree steps drew a hexagon. */
const VERTEX_ANGLES = [-100, -35, 40, 125, 205];

/**
 * The capture moment: the zone loop fills Dust Gray → Pulse Green, the route
 * touches it, trail dots light clockwise round it, the stamp pops, and a small
 * gold/green particle burst celebrates. Core Animated only.
 */
export default function ZoneCapturedScreen() {
  const router = useRouter();
  const { id, kind, defended } = useLocalSearchParams<{
    id: string;
    kind?: string;
    defended?: string;
  }>();
  const zone = useGameStore((s) => s.zones.find((z) => z.id === id));
  const isDefend = kind === "defended";
  const defendedCount = Number(defended ?? "0") || 0;

  const fill = useRef(new Animated.Value(0)).current;
  const stamp = useRef(new Animated.Value(0)).current;
  const vertices = useRef(VERTEX_ANGLES.map(() => new Animated.Value(0))).current;
  const particles = useRef(
    Array.from({ length: 8 }, () => new Animated.Value(0)),
  ).current;
  const particleSpecs = useMemo(
    () =>
      Array.from({ length: 8 }, (_, i) => ({
        angle: (i / 8) * Math.PI * 2 + 0.4,
        dist: 70 + (i % 3) * 22,
        color: i % 2 === 0 ? palette.moveGold : palette.pulseGreen,
      })),
    [],
  );

  useEffect(() => {
    successFeedback();
    Animated.sequence([
      Animated.timing(fill, {
        toValue: 1,
        duration: 700,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.stagger(
        90,
        vertices.map((v) =>
          Animated.spring(v, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }),
        ),
      ),
      Animated.parallel([
        Animated.spring(stamp, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
        Animated.stagger(
          40,
          particles.map((p) =>
            Animated.timing(p, {
              toValue: 1,
              duration: 900,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ),
        ),
      ]),
    ]).start();
  }, [fill, stamp, vertices, particles]);

  const done = useCallback(() => {
    clearLastSession();
    router.dismissAll();
  }, [router]);

  /* Hardware Back leaves the same way the button does. Popping this screen
     instead would navigate away with the finished session — its route
     coordinates and display seed — still held in module memory. Nothing here is
     unsaved: the save that produced this celebration already completed, so
     there is nothing to confirm. */
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { done(); return true; });
    return () => sub.remove();
  }, [done]);

  if (!zone) {
    return (
      <Screen>
        <View style={styles.missing}>
          <Text style={styles.missingText}>Place not found.</Text>
          <Button label="Back to Today" variant="secondary" onPress={done} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      {/* Scrollable celebration, pinned actions.
          The stage shrinks (Astra gave it a 160 floor) but the four text blocks
          below it do not, so at the largest supported font on a 320x640 screen
          the zone name, the meters line and the preview note could be clipped
          with no way to reach them. Centred while it fits, scrollable when it
          does not; the footer was already outside this column and stays there. */}
      <ScrollView
        style={styles.centerScroll}
        contentContainerStyle={styles.center}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.kicker, isDefend ? styles.kickerDefend : null]}>
          {isDefend ? "Defense refreshed" : "Personal preview"}
        </Text>

        <View style={styles.stage}>
          {/* An abstract lattice, and deliberately not a map.
              This stage used to draw two horizontal "roads", one vertical
              cross-street and a nine-dot route line leading into the loop. None
              of it came from the session: the roads were painted at fixed
              percentages and the route was a fixed row of dots. On a capture
              screen — the one moment the app tells you you have taken ground —
              that reads as the streets you walked to take it, which is a
              geographic claim the screen cannot support and never could.
              What replaces it makes no claim: concentric rings around the cell,
              which say "this area, and its surroundings" without asserting
              anything about what is in them. */}
          {[1, 0.72, 0.46].map((scale) => (
            <View
              key={scale}
              style={[styles.ring, { width: 280 * scale, height: 280 * scale, borderRadius: (280 * scale) / 2 }]}
            />
          ))}

          {/* the loop fills dust → pulse green */}
          <View style={styles.markWrap}>
            <LoopMark size={MARK} color={tints.neutral} />
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: fill }]}>
              <LoopMark size={MARK} color={tints.green} coreColor={palette.pulseGreen} />
            </Animated.View>
            {/* trail dots light clockwise */}
            {VERTEX_ANGLES.map((deg, i) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <Animated.View
                  key={deg}
                  style={[
                    styles.vertex,
                    {
                      left: MARK / 2 + Math.cos(rad) * (MARK / 2) - 5,
                      top: MARK_H / 2 + Math.sin(rad) * (MARK_H / 2) - 5,
                      opacity: vertices[i],
                      transform: [{ scale: vertices[i] }],
                    },
                  ]}
                />
              );
            })}
          </View>

          {/* particles */}
          {particleSpecs.map((spec, i) => (
            <Animated.View
              key={i}
              style={[
                styles.particle,
                {
                  backgroundColor: spec.color,
                  opacity: particles[i].interpolate({
                    inputRange: [0, 0.2, 1],
                    outputRange: [0, 1, 0],
                  }),
                  transform: [
                    {
                      translateX: particles[i].interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, Math.cos(spec.angle) * spec.dist],
                      }),
                    },
                    {
                      translateY: particles[i].interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, Math.sin(spec.angle) * spec.dist - 24],
                      }),
                    },
                  ],
                },
              ]}
            />
          ))}

          {/* stamp */}
          <Animated.View
            style={[
              styles.stamp,
              isDefend ? styles.stampDefend : null,
              {
                opacity: stamp,
                transform: [
                  { scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
                  { rotate: "-4deg" },
                ],
              },
            ]}
          >
            <Text style={[styles.stampText, isDefend ? styles.stampTextDefend : null]}>
              {isDefend ? "Place Defended" : "Place Explored"}
            </Text>
          </Animated.View>
        </View>

        <Text style={styles.title}>{zone.name}</Text>
        <Text style={styles.sub}>
          {isDefend
            ? `Defense refreshed · Control +${10}`
            : `Control ${zone.controlPercent}% · Defense ${zone.defensePercent}%`}
        </Text>
        {!isDefend && defendedCount > 0 ? (
          <Text style={styles.alsoDefended}>
            Also defended {defendedCount} of your place{defendedCount > 1 ? "s" : ""} on the way.
          </Text>
        ) : null}

        <View style={styles.noteCard}>
          <Text style={styles.noteText}>
            Your ground is a personal preview kept on this device. It is not
            ownership of a place and never pays out.
          </Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          label="View place"
          icon="map-outline"
          variant="secondary"
          onPress={() => router.push({ pathname: "/zone/[id]", params: { id: zone.id } })}
        />
        <Button label="Back to Today" icon="home" onPress={done} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerScroll: { flex: 1 },
  /* `flexGrow` keeps the celebration vertically centred while it fits, and lets
     it scroll once large text makes it taller than the screen. */
  center: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: spacing.md },
  kicker: { ...type.kicker, color: colors.text, letterSpacing: 2 },
  stage: {
    width: "100%",
    height: 280,
    flexShrink: 1,
    minHeight: 160,
    borderRadius: radius.xl,
    /* The Routes finish hero: a deep forest panel behind the celebration. */
    backgroundColor: palette.forest,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginVertical: spacing.sm,
  },
  /* Non-geographic by construction: a ring has no direction and cannot be
     read as a street. Bordered rather than filled so the loop stays the
     brightest thing on the stage. */
  ring: {
    position: "absolute",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  markWrap: { width: MARK, height: MARK_H },
  vertex: {
    position: "absolute",
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: palette.voltMint,
    ...glow(palette.voltMint),
  },
  particle: {
    position: "absolute",
    width: 8,
    height: 9,
    borderRadius: 2,
  },
  stamp: {
    position: "absolute",
    top: spacing.lg,
    right: spacing.lg,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: palette.pulseGreen,
    borderRadius: radius.pill,
    paddingVertical: 7,
    paddingHorizontal: spacing.md,
    ...shadows.card,
  },
  stampText: {
    ...type.kicker,
    color: ink.green,
    fontSize: 12,
  },
  stampDefend: { borderColor: palette.forest },
  stampTextDefend: { color: palette.forest },
  kickerDefend: { color: palette.forest },
  alsoDefended: { ...type.captionStrong, fontSize: 12.5, color: ink.green },
  title: { ...type.display, fontSize: 30 },
  sub: { ...type.body, fontSize: 14.5 },
  noteCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
    ...shadows.card,
  },
  noteText: { ...type.caption, fontSize: 12, textAlign: "center", color: colors.textFaint },
  footer: { paddingVertical: spacing.md, gap: spacing.sm },
  missing: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.lg },
  missingText: { ...type.body },
});
