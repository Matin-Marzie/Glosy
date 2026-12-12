import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import TouchableOpacity from '@/components/TouchableOpacity';
import { useVibration } from '@/hooks/useVibration';
import type { StreakDay, StreakExtension } from '@/utils/streak';

/**
 * The "streak extended" celebration: a fire igniting, the count rolling up
 * (4 → 5), the last 7 days with today lighting up, a sound and vibrations,
 * then CONTINUE.
 *
 * Independent of any game: give it what recordGameFinished (StreakContext)
 * returned. It shows while `extension` is set and calls onContinue when
 * dismissed. It is an overlay filling its parent, not a Modal, so it can be
 * placed inside a screen or inside another Modal (iOS can't show a second
 * Modal on top of one).
 *
 *   const extension = recordGameFinished('practice');
 *   ...
 *   <StreakExtended extension={extension} onContinue={() => setExtension(null)} />
 */
type Props = {
  extension: StreakExtension | null;
  onContinue: () => void;
  // Lets the user's per-game vibration switch apply
  vibrationGame?: 'wordle' | 'wordOfWonders';
};

// How long a screen waits after the celebration closes before moving on
// (e.g. closing a game's finish screen), so the two don't run together.
export const AFTER_STREAK_DELAY_MS = 1000;

export default function StreakExtended({ extension, onContinue, vibrationGame }: Props) {
  // Load the sound while the parent screen is already showing (e.g. a game's
  // finish screen, during its coin animation), so it plays the moment the
  // celebration appears instead of waiting for the file to load
  useEffect(() => {
    getStreakSound();
  }, []);

  if (!extension) return null;
  // Mounted fresh each time, so every showing plays from the start
  return <Celebration extension={extension} onContinue={onContinue} vibrationGame={vibrationGame} />;
}

const ORANGE = '#FF8A00';
const FLAME_OUTER = '#FF5A1F';
const FLAME_MIDDLE = '#FF9E1B';
const FLAME_INNER = '#FFE066';
const DAY_OFF = '#3a3a3c';

// When each part happens, in ms from the start. streak-extend.mp3 is timed to
// match: a rising whoosh from 0, a chime at ~650 when the number rolls.
const T_IGNITE = 150;
const T_COUNT = 650;
const T_TEXT = 950;
const T_DAYS = 1050;
const T_TODAY = 1400;
const T_BUTTON = 1750;

const FLAME_SIZE = 96;
const COUNT_HEIGHT = 72;

const streakSound = require('@/assets/sounds/streak-extend.mp3');

// One player for the whole app, created on first use and kept: the file is
// loaded once, and every celebration after that plays it without delay.
let streakSoundPlayer: AudioPlayer | null = null;
function getStreakSound(): AudioPlayer | null {
  if (!streakSoundPlayer) {
    try {
      const player = createAudioPlayer(streakSound);
      // When it finishes, go back to the start right away, so the next
      // celebration only has to call play(). A finished player otherwise
      // stays at its end, and play() there does nothing.
      player.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish) {
          player.pause();
          player.seekTo(0).catch(() => {});
        }
      });
      streakSoundPlayer = player;
    } catch {
      // No sound is better than no celebration
    }
  }
  return streakSoundPlayer;
}

function playStreakSound() {
  const player = getStreakSound();
  if (!player) return;
  try {
    if (player.currentTime > 0.05) {
      // Not at the start (e.g. the last one was cut short): finish seeking
      // before playing. Without the await, play() can run first, and the
      // seek then stops it.
      player.seekTo(0).then(() => player.play()).catch(() => {});
    } else {
      player.play();
    }
  } catch {
    // No sound is better than no celebration
  }
}

function Celebration({ extension, onContinue, vibrationGame }: Required<Pick<Props, 'onContinue'>> & { extension: StreakExtension; vibrationGame?: Props['vibrationGame'] }) {
  const vibrate = useVibration();
  const [ready, setReady] = useState(false);

  const backdrop = useSharedValue(0);
  const ignite = useSharedValue(0);
  const burst = useSharedValue(0);
  const count = useSharedValue(0);
  const text = useSharedValue(0);
  const button = useSharedValue(0);

  useEffect(() => {
    // First, so the sound starts with the animation
    playStreakSound();

    backdrop.value = withTiming(1, { duration: 220 });
    ignite.value = withDelay(T_IGNITE, withSpring(1, { damping: 9, stiffness: 140, mass: 0.8 }));
    burst.value = withDelay(T_IGNITE, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }));
    count.value = withDelay(T_COUNT, withSpring(1, { damping: 12, stiffness: 160 }));
    text.value = withDelay(T_TEXT, withTiming(1, { duration: 350 }));
    button.value = withDelay(T_BUTTON, withTiming(1, { duration: 300 }));

    const options = { type: 'animation' as const, game: vibrationGame };
    const timers = [
      setTimeout(() => vibrate(40, options), T_IGNITE + 100),
      setTimeout(() => vibrate(20, options), T_COUNT),
      setTimeout(() => vibrate(10, options), T_TODAY + 150),
      setTimeout(() => setReady(true), T_BUTTON),
    ];
    return () => timers.forEach(clearTimeout);
    // Runs once per showing: the component is remounted for each one
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.value }));
  const flameStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, 0.35 + ignite.value),
    transform: [{ scale: 0.35 + 0.65 * ignite.value }],
  }));
  const burstStyle = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - burst.value),
    transform: [{ scale: 0.6 + 1.8 * burst.value }],
  }));
  const oldCountStyle = useAnimatedStyle(() => ({
    opacity: 1 - count.value,
    transform: [{ translateY: -COUNT_HEIGHT * count.value }],
  }));
  const newCountStyle = useAnimatedStyle(() => ({
    opacity: count.value,
    transform: [{ translateY: COUNT_HEIGHT * (1 - count.value) }],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: text.value,
    transform: [{ translateY: 12 * (1 - text.value) }],
  }));
  const buttonStyle = useAnimatedStyle(() => ({
    opacity: button.value,
    transform: [{ translateY: 20 * (1 - button.value) }],
  }));

  const message = extension.to === 1
    ? 'You started a streak! Finish a game tomorrow to keep it going.'
    : "You're on fire! Come back tomorrow to keep it going.";

  return (
    <View style={styles.fill} accessibilityViewIsModal accessibilityLabel={`${extension.to} day streak. ${message}`}>
      {/* Behind the content: no zIndex/elevation of its own, and taps pass through */}
      <Animated.View style={[styles.backdrop, backdropStyle]} pointerEvents="none" />

      <View style={styles.content}>
        <View style={styles.flameArea}>
          <Animated.View style={[styles.burst, burstStyle]} />
          <Sparks />
          <Animated.View style={flameStyle}>
            <Flame size={FLAME_SIZE} />
          </Animated.View>
        </View>

        {/* The number rolls: the old one slides up and out, the new one in */}
        <View style={styles.countBox}>
          <Animated.Text style={[styles.count, styles.countLayer, oldCountStyle]}>{extension.from}</Animated.Text>
          <Animated.Text style={[styles.count, styles.countLayer, newCountStyle]}>{extension.to}</Animated.Text>
        </View>

        <Animated.View style={[styles.center, textStyle]}>
          <Text style={styles.label}>day streak</Text>
        </Animated.View>

        <View style={styles.days}>
          {extension.days.map((day, i) => (
            <Day key={day.date} day={day} delay={T_DAYS + i * 40} />
          ))}
        </View>

        <Animated.View style={[styles.center, textStyle]}>
          <Text style={styles.message}>{message}</Text>
        </Animated.View>
      </View>

      <Animated.View style={[styles.buttonArea, buttonStyle]} pointerEvents={ready ? 'auto' : 'none'}>
        {/* @ts-expect-error TouchableOpacity is JS; its `game = undefined` default types it as only undefined */}
        <TouchableOpacity style={styles.button} onPress={onContinue} disabled={!ready} game={vibrationGame}>
          <Text style={styles.buttonText}>CONTINUE</Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

// A flame of three teardrops (squares with one sharp corner, turned to point
// up), each flickering at its own pace.
function Flame({ size }: { size: number }) {
  const outer = useFlicker(320);
  const middle = useFlicker(240);
  const inner = useFlicker(180);
  return (
    <View style={{ width: size * 1.5, height: size * 1.6, alignItems: 'center', justifyContent: 'flex-end' }}>
      <FlameLayer size={size} color={FLAME_OUTER} flicker={outer} amount={0.07} bottom={0} />
      <FlameLayer size={size * 0.7} color={FLAME_MIDDLE} flicker={middle} amount={0.09} bottom={size * 0.04} />
      <FlameLayer size={size * 0.42} color={FLAME_INNER} flicker={inner} amount={0.12} bottom={size * 0.08} />
    </View>
  );
}

function useFlicker(duration: number) {
  const value = useSharedValue(0);
  useEffect(() => {
    value.value = withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [duration, value]);
  return value;
}

function FlameLayer({ size, color, flicker, amount, bottom }: { size: number; color: string; flicker: SharedValue<number>; amount: number; bottom: number }) {
  const style = useAnimatedStyle(() => ({
    transform: [
      { scaleY: 1 + amount * flicker.value },
      { scaleX: 1 - amount * 0.6 * flicker.value },
    ],
  }));
  return (
    <Animated.View style={[{ position: 'absolute', bottom, transformOrigin: 'bottom' }, style]}>
      <View
        style={{
          width: size,
          height: size,
          marginBottom: size * 0.1,
          backgroundColor: color,
          borderRadius: size / 2,
          borderTopLeftRadius: 0,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </Animated.View>
  );
}

// Embers rising from the flame and fading, over and over.
const SPARKS = [
  { x: -34, delay: 0, rise: 110 },
  { x: 26, delay: 260, rise: 130 },
  { x: -8, delay: 520, rise: 150 },
  { x: 40, delay: 780, rise: 100 },
  { x: -42, delay: 1040, rise: 125 },
  { x: 12, delay: 1300, rise: 140 },
];

function Sparks() {
  return (
    <View style={styles.sparks} pointerEvents="none">
      {SPARKS.map((spark, i) => <Spark key={i} {...spark} />)}
    </View>
  );
}

function Spark({ x, delay, rise }: { x: number; delay: number; rise: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(T_IGNITE + delay, withRepeat(withTiming(1, { duration: 1300, easing: Easing.out(Easing.quad) }), -1, false));
  }, [delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value === 0 ? 0 : 1 - t.value,
    transform: [{ translateX: x * (0.4 + 0.6 * t.value) }, { translateY: -rise * t.value }, { scale: 1 - 0.5 * t.value }],
  }));
  return <Animated.View style={[styles.spark, style]} />;
}

// One day of the last 7: lit if played. Today starts unlit and lights up.
function Day({ day, delay }: { day: StreakDay; delay: number }) {
  const appear = useSharedValue(0);
  const light = useSharedValue(day.played && !day.isToday ? 1 : 0);
  useEffect(() => {
    appear.value = withDelay(delay, withTiming(1, { duration: 250 }));
    if (day.isToday) {
      light.value = withDelay(T_TODAY, withTiming(1, { duration: 300 }));
    }
  }, [appear, light, day.isToday, delay]);

  const pop = useSharedValue(1);
  useEffect(() => {
    if (day.isToday) pop.value = withDelay(T_TODAY, withSequence(withSpring(1.3, { damping: 6 }), withSpring(1)));
  }, [day.isToday, pop]);

  const columnStyle = useAnimatedStyle(() => ({
    opacity: appear.value,
    transform: [{ translateY: 10 * (1 - appear.value) }],
  }));
  const circleStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(light.value, [0, 1], [DAY_OFF, ORANGE]),
    transform: [{ scale: pop.value }],
  }));
  const iconStyle = useAnimatedStyle(() => ({ opacity: light.value }));

  return (
    <Animated.View style={[styles.day, columnStyle]}>
      <Text style={[styles.dayLabel, day.isToday && styles.dayLabelToday]}>{day.label}</Text>
      <Animated.View style={[styles.dayCircle, circleStyle]}>
        <Animated.View style={iconStyle}>
          <Ionicons name="flame" size={16} color="#fff" />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Above the finish screen it's placed in
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 100,
    elevation: 100,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(12, 12, 14, 0.92)',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  center: {
    alignItems: 'center',
  },
  flameArea: {
    width: 220,
    height: 190,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: 4,
  },
  burst: {
    position: 'absolute',
    bottom: 30,
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 6,
    borderColor: FLAME_MIDDLE,
  },
  sparks: {
    position: 'absolute',
    bottom: 60,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  spark: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: FLAME_INNER,
  },
  countBox: {
    height: COUNT_HEIGHT,
    minWidth: 120,
    overflow: 'hidden',
    alignItems: 'center',
  },
  countLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
  },
  count: {
    fontSize: 64,
    lineHeight: COUNT_HEIGHT,
    fontWeight: '800',
    color: ORANGE,
  },
  label: {
    fontSize: 20,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 28,
  },
  days: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 28,
  },
  day: {
    alignItems: 'center',
    gap: 6,
  },
  dayLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#8e8e93',
  },
  dayLabelToday: {
    color: ORANGE,
  },
  dayCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    fontSize: 16,
    lineHeight: 22,
    color: '#d1d1d6',
    textAlign: 'center',
  },
  buttonArea: {
    paddingHorizontal: 32,
    paddingBottom: 48,
  },
  button: {
    backgroundColor: ORANGE,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 1,
  },
});
