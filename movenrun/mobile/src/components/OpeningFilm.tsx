import { memo, useCallback, useEffect, useState } from "react";
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const FILM = require("../../assets/film/opening.mp4");
const FIRST = require("../../assets/film/opening-first.webp");
const LAST = require("../../assets/film/opening-last.webp");

/** The film has run to its end since the app was opened. */
let seen = false;

/**
 * The opening film: from orbit down into a small made-up city, where a walk
 * round the park closes a loop and the ground turns green. The city is nowhere
 * in particular, so it reads the same in every state, and it needs no location.
 *
 * It plays once and then rests on its last picture; coming back to the screen
 * shows that picture too. It is silent, never stops the player's own music, and
 * pauses when the screen is covered.
 *
 * A still stands in until the first video frame is ready. With Reduce Motion
 * on, or if the phone cannot play the film, the finished loop is shown instead.
 */
export const OpeningFilm = memo(function OpeningFilm({ playing, style }: { playing: boolean; style?: StyleProp<ViewStyle> }) {
  const reducedMotion = useReducedMotion();
  const [over, setOver] = useState(seen);
  const end = useCallback(() => setOver(true), []);
  const still = reducedMotion || over;
  return (
    <View style={[styles.root, style]} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {/* The last picture waits underneath, so the film can end without a blink. */}
      <Image source={LAST} style={styles.fill} resizeMode="cover" fadeDuration={0} />
      {still ? null : <Image source={FIRST} style={styles.fill} resizeMode="cover" fadeDuration={0} />}
      {still ? null : <Film playing={playing} onOver={end} />}
    </View>
  );
});

function Film({ playing, onOver }: { playing: boolean; onOver: () => void }) {
  const [ready, setReady] = useState(false);
  const player = useVideoPlayer(FILM, (p) => {
    p.loop = false;
    p.muted = true;
    p.audioMixingMode = "mixWithOthers";
    p.keepScreenOnWhilePlaying = false;
  });

  useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [player, playing]);

  useEffect(() => {
    const failed = player.addListener("statusChange", ({ status }) => { if (status === "error") onOver(); });
    const ended = player.addListener("playToEnd", () => { seen = true; onOver(); });
    return () => { failed.remove(); ended.remove(); };
  }, [player, onOver]);

  return (
    <VideoView
      player={player}
      style={[styles.fill, { opacity: ready ? 1 : 0 }]}
      contentFit="cover"
      nativeControls={false}
      surfaceType="textureView"
      onFirstFrameRender={() => setReady(true)}
    />
  );
}

const styles = StyleSheet.create({
  root: { overflow: "hidden" },
  fill: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
});
