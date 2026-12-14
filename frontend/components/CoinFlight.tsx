import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';

type Point = { x: number; y: number };

// Where each coin is thrown before it flies to the balance, from the starting
// point. Fixed values, so it looks the same each time.
const THROWN: Point[] = [
  { x: -34, y: -30 }, { x: 46, y: -22 }, { x: -78, y: -8 }, { x: 14, y: -44 },
  { x: 92, y: -4 }, { x: -56, y: 14 }, { x: 64, y: 18 }, { x: -8, y: 8 },
];

// Lets the closing ad leave the screen first
const START_MS = 250;
// Between one coin and the next
const STAGGER_MS = 60;
const THROW_MS = 260;
const FLY_MS = 440;
const END_MS = START_MS + (THROWN.length - 1) * STAGGER_MS + THROW_MS + FLY_MS;

/** When each coin reaches the balance, in ms after CoinFlight is mounted. */
export const COIN_LANDINGS_MS = THROWN.map((_, i) => START_MS + i * STAGGER_MS + THROW_MS + FLY_MS);

const COIN_SIZE = 24;
const EASE_OUT = Easing.bezierFn(0.23, 1, 0.32, 1);
const EASE_IN_OUT = Easing.bezierFn(0.77, 0, 0.175, 1);

/**
 * Coins thrown up from `from` that fly to `to`, once, when mounted. The
 * points are centers, inside the parent. Only for show: whoever uses it adds
 * the coins.
 */
export default function CoinFlight({ from, to }: { from: Point; to: Point }) {
  const elapsed = useSharedValue(0);

  useEffect(() => {
    elapsed.set(withTiming(END_MS, { duration: END_MS, easing: Easing.linear }));
  }, [elapsed]);

  return THROWN.map((thrown, i) => (
    <Coin key={i} from={from} to={to} thrown={thrown} startAt={START_MS + i * STAGGER_MS} elapsed={elapsed} />
  ));
}

type CoinProps = { from: Point; to: Point; thrown: Point; startAt: number; elapsed: SharedValue<number> };

function Coin({ from, to, thrown, startAt, elapsed }: CoinProps) {
  const style = useAnimatedStyle(() => {
    const time = elapsed.get() - startAt;
    const out = EASE_OUT(Math.min(1, Math.max(0, time / THROW_MS)));
    const fly = EASE_IN_OUT(Math.min(1, Math.max(0, (time - THROW_MS) / FLY_MS)));
    const x = from.x + thrown.x * out;
    const y = from.y + thrown.y * out;
    return {
      opacity: time <= 0 || fly >= 1 ? 0 : Math.min(1, time / 80),
      transform: [
        { translateX: x + (to.x - x) * fly - COIN_SIZE / 2 },
        { translateY: y + (to.y - y) * fly - COIN_SIZE / 2 },
        { scale: interpolate(out, [0, 1], [0.6, 1]) },
      ],
    };
  });

  return (
    <Animated.Text style={[styles.coin, style]} allowFontScaling={false} pointerEvents="none" importantForAccessibility="no">
      🪙
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  coin: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: COIN_SIZE,
    height: COIN_SIZE,
    fontSize: 18,
    lineHeight: COIN_SIZE,
    textAlign: 'center',
  },
});
