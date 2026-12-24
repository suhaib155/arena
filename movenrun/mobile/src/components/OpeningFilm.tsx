import { memo, useEffect, useState } from "react";
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const FILM = require("../../assets/film/opening.mp4");
const FIRST = require("../../assets/film/opening-first.webp");
const LAST = require("../../assets/film/opening-last.webp");

/**
 * The opening film: from orbit down to one park, where a demo walk closes a
 * loop and the ground turns green. It is silent, never stops the player's own
 * music, and pauses when the screen is covered.
 *
 * A still stands in until the first video frame is ready. With Reduce Motion
 * on, or if the phone cannot play the film, the finished loop is shown instead.
 */
export const OpeningFilm = memo(function OpeningFilm({ playing, style }: { playing: boolean; style?: StyleProp<ViewStyle> }) {
  const reducedMotion = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const still = reducedMotion || failed;
  return (
    <View style={[styles.root, style]} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Image source={still ? LAST : FIRST} style={styles.fill} resizeMode="cover" fadeDuration={0} />
      {still ? null : <Film playing={playing} onFailed={() => setFailed(true)} />}
    </View>
  );
});

function Film({ playing, onFailed }: { playing: boolean; onFailed: () => void }) {
  const [ready, setReady] = useState(false);
  const player = useVideoPlayer(FILM, (p) => {
    p.loop = true;
    p.muted = true;
    p.audioMixingMode = "mixWithOthers";
    p.keepScreenOnWhilePlaying = false;
  });

  useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [player, playing]);

  useEffect(() => {
    const sub = player.addListener("statusChange", ({ status }) => { if (status === "error") onFailed(); });
    return () => sub.remove();
  }, [player, onFailed]);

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
