import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

/**
 * "+1000" coins: a gold coin spins while the number counts up and small coins
 * spring up behind it like a fountain, then the number pops. Only shows the
 * reward; whoever uses it adds the coins.
 *
 * Starts `delay` ms after it's mounted and takes COIN_REWARD_MS. The number is
 * gold, for dark backgrounds; pass a darker `color` for light ones.
 */
export const COIN_REWARD_MS = 1000;

const COIN = '#FFC93C';
const COIN_EDGE = '#E0A100';
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export default function CoinReward({ amount, delay, color = COIN, style }: { amount: number; delay: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const reducedMotion = useReducedMotion();
  const count = useCountUp(amount, delay, reducedMotion);

  const appear = useSharedValue(0);
  const progress = useSharedValue(0);
  const pop = useSharedValue(1);

  useEffect(() => {
    appear.set(withDelay(delay, withTiming(1, { duration: 250, easing: EASE_OUT })));
    progress.set(withDelay(delay, withTiming(1, { duration: COIN_REWARD_MS, easing: Easing.linear })));
    pop.set(withDelay(delay + COIN_REWARD_MS, withSequence(
      withTiming(1.25, { duration: 130, easing: EASE_OUT }),
      withTiming(1, { duration: 300, easing: EASE_OUT }),
    )));
  }, [appear, progress, pop, delay]);

  const rowStyle = useAnimatedStyle(() => ({
    opacity: appear.get(),
    transform: [{ translateY: 14 * (1 - appear.get()) }, { scale: pop.get() }],
  }));
  // Three turns, slowing down, ending face on. Squeezing the width looks the
  // same as a 3D turn for a flat coin, on every platform.
  const coinStyle = useAnimatedStyle(() => {
    const eased = 1 - (1 - progress.get()) ** 2;
    return { transform: [{ scaleX: Math.cos(eased * Math.PI * 6) }] };
  });

  return (
    <View style={[styles.container, style]} accessible accessibilityLabel={`You earned ${amount} coins`}>
      {!reducedMotion && (
        <View style={styles.fountain} pointerEvents="none">
          {FOUNTAIN.map((coin, i) => <FountainCoin key={i} {...coin} progress={progress} />)}
        </View>
      )}
      <Animated.View style={[styles.row, rowStyle]}>
        <Animated.View style={[styles.coin, coinStyle]}>
          <View style={styles.coinInner} />
        </Animated.View>
        <Text style={[styles.amount, { color }]} allowFontScaling={false}>+{count}</Text>
      </Animated.View>
    </View>
  );
}

// 0 up to `amount`, fast at first. Only this component renders again for it.
export function useCountUp(amount: number, delay: number, skip: boolean) {
  const [count, setCount] = useState(skip ? amount : 0);
  useEffect(() => {
    if (skip) {
      setCount(amount);
      return;
    }
    const startAt = Date.now() + delay;
    const timer = setInterval(() => {
      const t = Math.min(1, (Date.now() - startAt) / COIN_REWARD_MS);
      if (t <= 0) return;
      setCount(Math.round(amount * (1 - (1 - t) ** 2)));
      if (t === 1) clearInterval(timer);
    }, 40);
    return () => clearInterval(timer);
  }, [amount, delay, skip]);
  return count;
}

// Fixed values, so it looks the same each time; they only spread the coins.
const FOUNTAIN = Array.from({ length: 14 }, (_, i) => ({
  x: (i - 6.5) * 17 + ((i * 5) % 3) * 6,
  height: 60 + ((i * 37) % 50),
  start: ((i * 7) % 14) / 14 * 0.35,
  size: 10 + ((i * 3) % 3) * 3,
}));

function FountainCoin({ x, height, start, size, progress }: (typeof FOUNTAIN)[number] & { progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    // Each coin starts a little later and takes the rest of the time left
    const t = Math.max(0, (progress.get() - start) / (1 - start));
    return {
      opacity: t === 0 ? 0 : interpolate(t, [0, 0.7, 1], [1, 1, 0]),
      transform: [
        { translateX: x * t },
        // Up and back down, as if thrown
        { translateY: -4 * height * t * (1 - t) },
        { scaleX: Math.cos(t * Math.PI * 5) },
      ],
    };
  });
  return <Animated.View style={[styles.fountainCoin, { width: size, height: size, borderRadius: size / 2 }, style]} />;
}

const COIN_SIZE = 34;

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  coin: {
    width: COIN_SIZE,
    height: COIN_SIZE,
    borderRadius: COIN_SIZE / 2,
    backgroundColor: COIN,
    borderWidth: 3,
    borderColor: COIN_EDGE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The raised edge inside a coin
  coinInner: {
    width: COIN_SIZE - 16,
    height: COIN_SIZE - 16,
    borderRadius: (COIN_SIZE - 16) / 2,
    borderWidth: 2,
    borderColor: COIN_EDGE,
  },
  // Digits of equal width, so the number doesn't jitter while counting
  amount: {
    fontSize: 32,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  fountain: {
    position: 'absolute',
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fountainCoin: {
    position: 'absolute',
    backgroundColor: COIN,
    borderWidth: 2,
    borderColor: COIN_EDGE,
  },
});
