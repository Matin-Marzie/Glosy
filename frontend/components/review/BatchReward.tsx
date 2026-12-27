import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import CoinReward, { COIN_REWARD_MS, useCountUp } from '@/components/level/CoinReward';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import { useVibration } from '@/hooks/useVibration';
import { createCelebrationSound, QUIET_VOLUME } from '@/utils/celebrationSound';

// Lets the last card leave before the coins start; the XP follows them
const T_COINS = 300;
const T_XP = T_COINS + COIN_REWARD_MS;
// The XP has counted up. Not after its pop too: the three notes are evenly spaced
const T_DONE = T_XP + COIN_REWARD_MS;
// Between the light taps while a number counts up
const TICK_MS = 120;

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

// batch-reward.mp3 is three rising bubble pops, timed from T_COINS on: one when the
// coins appear, one for the XP (T_XP) and one for the button shown at T_DONE
export const batchRewardSound = createCelebrationSound(require('@/assets/sounds/batch-reward.mp3'), QUIET_VOLUME);

/**
 * What a finished batch of flashcards paid: the coins count up, then the XP,
 * each with a note and light vibrations that end in a stronger one. Plays
 * once, when mounted, and only shows the reward; whoever uses it adds it.
 * `onDone` is called when both have counted up.
 */
export default function BatchReward({ amount, onDone }: { amount: number; onDone: () => void }) {
  const isDark = useColorScheme() === 'dark';
  const reducedMotion = useReducedMotion();
  const vibrate = useVibration();

  useEffect(() => {
    const timers = [setTimeout(() => batchRewardSound.play(), T_COINS)];
    for (const start of [T_COINS, T_XP]) {
      for (let t = 0; !reducedMotion && t < COIN_REWARD_MS - TICK_MS; t += TICK_MS) {
        timers.push(setTimeout(() => vibrate(10, { type: 'animation' }), start + t));
      }
      timers.push(setTimeout(() => vibrate(50, { type: 'animation' }), start + COIN_REWARD_MS));
    }
    timers.push(setTimeout(onDone, T_DONE));
    return () => {
      timers.forEach(clearTimeout);
      batchRewardSound.stop();
    };
    // Runs once: it's mounted fresh for each batch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.row}>
      <CoinReward amount={amount} delay={T_COINS} color={isDark ? undefined : '#B27B00'} style={[styles.box, styles.coinBox]} />
      <XpReward amount={amount} delay={T_XP} color={isDark ? DARK_COLORS.text : '#111827'} />
    </View>
  );
}

/** "+10 XP" in the manner of CoinReward: the star spins while it counts up, then it pops. */
function XpReward({ amount, delay, color }: { amount: number; delay: number; color: string }) {
  const count = useCountUp(amount, delay, useReducedMotion());
  const appear = useSharedValue(0);
  const progress = useSharedValue(0);
  const pop = useSharedValue(1);

  useEffect(() => {
    appear.set(withDelay(delay, withTiming(1, { duration: 250, easing: EASE_OUT })));
    progress.set(withDelay(delay, withTiming(1, { duration: COIN_REWARD_MS, easing: Easing.out(Easing.quad) })));
    pop.set(withDelay(delay + COIN_REWARD_MS, withSequence(
      withTiming(1.25, { duration: 130, easing: EASE_OUT }),
      withTiming(1, { duration: 300, easing: EASE_OUT }),
    )));
  }, [appear, progress, pop, delay]);

  const contentStyle = useAnimatedStyle(() => ({
    opacity: appear.get(),
    transform: [{ translateY: 14 * (1 - appear.get()) }, { scale: pop.get() }],
  }));
  const starStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${progress.get() * 720}deg` }],
  }));

  return (
    <View style={[styles.box, styles.xpBox]} accessible accessibilityLabel={`You earned ${amount} XP`}>
      <Animated.View style={[styles.xpContent, contentStyle]}>
        <Animated.Text style={[styles.star, starStyle]} allowFontScaling={false}>⭐</Animated.Text>
        <Text style={[styles.xpText, { color }]} allowFontScaling={false}>+{count} XP</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 32,
  },
  box: {
    flex: 1,
    height: 72,
    marginBottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: 16,
  },
  coinBox: {
    borderColor: '#E0A100',
  },
  xpBox: {
    borderColor: PRIMARY_COLOR,
  },
  xpContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  star: {
    fontSize: 22,
  },
  // Digits of equal width, so the number doesn't jitter while counting
  xpText: {
    fontSize: 24,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
