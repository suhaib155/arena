import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";

import { boardColors, colors, palette, playerColors, radius, spacing, type } from "@/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { contestPoint, flagArea, type Board, type BoardArea, type Point } from "@/lib/territoryBoard";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface TerritoryBoardProps {
  board: Board;
  selectedId?: string | null;
  onSelect?: (area: BoardArea) => void;
}

function areaColour(area: BoardArea): string {
  if (area.owner.kind === "you") return playerColors.you.color;
  const slots = playerColors.slots;
  return slots[area.owner.slot % slots.length].color;
}

/** A viewBox that covers the container while keeping the 0-100 board centred. */
function viewFor(w: number, h: number) {
  if (w <= 0 || h <= 0) return { x: 0, y: 0, w: 100, h: 100 };
  if (h >= w) {
    const vw = (100 * w) / h;
    // Portrait: show the full board height and trim the sides evenly.
    return { x: 50 - vw / 2, y: 0, w: vw, h: 100 };
  }
  const vh = (100 * h) / w;
  return { x: 0, y: 50 - vh / 2, w: 100, h: vh };
}

/**
 * The city board: real roads on quiet paper, every held loop filled in its
 * owner's colour. Yours glow green and carry the flag; a shield draws a
 * dashed ring that follows the loop; a coral pulse marks where a rival is
 * pressing in. Areas are tappable.
 */
function TerritoryBoardView({ board, selectedId, onSelect }: TerritoryBoardProps) {
  const reducedMotion = useReducedMotion();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const view = viewFor(size.w, size.h);
  const zoom = 1.18; // a little closer than the full patch: the loops read as places
  const vw = view.w / zoom;
  const vh = view.h / zoom;
  const vx = view.x + (view.w - vw) / 2;
  const vy = view.y + (view.h - vh) / 2;
  const flag = useMemo(() => flagArea(board.areas), [board.areas]);
  const byId = useMemo(() => new Map(board.areas.map((a) => [a.id, a])), [board.areas]);
  const contests = useMemo(
    () =>
      board.areas.flatMap((a) => {
        const rival = a.contestedBy ? byId.get(a.contestedBy) : undefined;
        return rival ? [{ id: a.id, at: contestPoint(a, rival) }] : [];
      }),
    [board.areas, byId],
  );

  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reducedMotion) return;
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: false }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reducedMotion]);
  const ringR = pulse.interpolate({ inputRange: [0, 1], outputRange: [1.2, 4.2] });
  const ringO = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] });

  const toScreen = ([x, y]: Point) => ({
    left: ((x - vx) / vw) * size.w,
    top: ((y - vy) / vh) * size.h,
  });

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ w: width, h: height });
  };

  const rivals = board.areas.filter((a) => a.owner.kind === "rival");
  const yours = board.areas.filter((a) => a.owner.kind === "you");
  const stroke = vw / 260;

  return (
    <View style={styles.root} onLayout={onLayout}>
      <Svg width="100%" height="100%" viewBox={`${vx} ${vy} ${vw} ${vh}`} preserveAspectRatio="xMidYMid slice">
        <Rect x={-50} y={-50} width={200} height={200} fill={boardColors.land} />
        <Path d={board.roads} stroke={boardColors.roadEdge} strokeWidth={stroke * 3.4} strokeLinecap="round" fill="none" />
        <Path d={board.roads} stroke={boardColors.road} strokeWidth={stroke * 2.2} strokeLinecap="round" fill="none" />

        {rivals.map((a) => {
          const c = areaColour(a);
          const selected = a.id === selectedId;
          return (
            <Path
              key={a.id}
              d={a.d}
              fill={c}
              fillOpacity={selected ? 0.5 : 0.32}
              stroke={c}
              strokeWidth={stroke * (selected ? 2.6 : 1.6)}
              strokeLinejoin="round"
              onPress={onSelect ? () => onSelect(a) : undefined}
            />
          );
        })}

        {yours.map((a) => {
          const selected = a.id === selectedId;
          return (
            <G key={a.id}>
              <Path d={a.d} fill="none" stroke={palette.pulseGreen} strokeOpacity={0.22} strokeWidth={stroke * 7}
                strokeLinejoin="round" />
              <Path
                d={a.d}
                fill={palette.pulseGreen}
                fillOpacity={selected ? 0.58 : 0.44}
                stroke={colors.primary}
                strokeWidth={stroke * (selected ? 2.8 : 2)}
                strokeLinejoin="round"
                onPress={onSelect ? () => onSelect(a) : undefined}
              />
              {a.shieldHours > 0 ? (
                <G transform={`translate(${a.centre[0]} ${a.centre[1]}) scale(1.09) translate(${-a.centre[0]} ${-a.centre[1]})`}>
                  <Path d={a.d} fill="none" stroke={boardColors.shield} strokeWidth={stroke * 1.2}
                    strokeDasharray={`${stroke * 3} ${stroke * 2.4}`} strokeLinejoin="round" />
                </G>
              ) : null}
            </G>
          );
        })}

        {contests.map((c) => (
          <G key={c.id}>
            {reducedMotion ? null : (
              <AnimatedCircle cx={c.at[0]} cy={c.at[1]} r={ringR} fill={boardColors.contested} fillOpacity={ringO} />
            )}
            <Circle cx={c.at[0]} cy={c.at[1]} r={1.3} fill={boardColors.contested} stroke={colors.surface} strokeWidth={stroke * 1.4} />
          </G>
        ))}
      </Svg>

      {size.w > 0
        ? board.areas.map((a) => {
            const pos = toScreen(a.centre);
            const isFlag = flag?.id === a.id;
            return (
              <View key={a.id} pointerEvents="none" style={[styles.labelWrap, pos]}>
                {isFlag ? (
                  <View style={styles.flag}>
                    <View style={styles.flagDot} />
                    <Text style={styles.flagText}>You</Text>
                  </View>
                ) : null}
                <Text style={[styles.place, a.owner.kind === "you" && styles.placeYours]} numberOfLines={1}>
                  {a.place}
                </Text>
              </View>
            );
          })
        : null}
    </View>
  );
}

export const TerritoryBoard = memo(TerritoryBoardView);

const LABEL_W = 140;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: boardColors.land, overflow: "hidden" },
  labelWrap: {
    position: "absolute",
    width: LABEL_W,
    marginLeft: -LABEL_W / 2,
    marginTop: -14,
    alignItems: "center",
    gap: 4,
  },
  place: {
    ...type.label,
    fontSize: 10.5,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: boardColors.label,
  },
  placeYours: { color: colors.primary },
  flag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  flagDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: palette.pulseGreen },
  flagText: { ...type.label, fontSize: 11, color: colors.surface },
});
