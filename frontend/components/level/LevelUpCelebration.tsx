import React, { useEffect, useState } from 'react';
import { Image, Modal, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, Vibration, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useIsFocused } from 'expo-router/react-navigation';
import { initialWindowMetrics, SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import TouchableOpacity from '@/components/TouchableOpacity';
import { useStreakLostMessage } from '@/components/streak/StreakLostModal';
import CoinReward, { COIN_REWARD_MS } from '@/components/level/CoinReward';
import { LEVEL_UP_COIN_REWARD, PRIMARY_COLOR } from '@/constants/App';
import { LANGUAGES_META } from '@/constants/SupportedLanguages';
import { PROFICIENCY_LEVELS } from '@/constants/Vocabulary';
import { DEFAULT_USER_PROFILE } from '@/constants/defaults';
import { useProfile } from '@/context/ProfileContext';
import { useProgress } from '@/context/ProgressContext';
import { useStreak } from '@/context/StreakContext';
import { useVibration } from '@/hooks/useVibration';
import { createCelebrationSound } from '@/utils/celebrationSound';
import { getFinishedLevel, getPendingLevelUp, type LevelLanguage } from '@/utils/levelProgress';

/**
 * The "level up" celebration: under the smiling cat, a bar from the old level
 * to the new one fills up while the phone vibrates and the bar shakes harder
 * and harder. When it's full it bursts into confetti, the cat jumps, and
 * "Level Up" appears. Then the coins earned are counted up.
 *
 * A level-up is found (useLevelCheck) when the language sheet opens, and after
 * the day's streak celebration, where StreakThenLevelUp shows LevelUpScreen
 * inside the game. It's saved with the mark level_up_from, removed only by
 * CONTINUE, so if the app is closed before that, it shows at the next start.
 * The coins are added together with removing the mark, so they're given once.
 */
export type LevelUp = { languageId: LevelLanguage['id']; languageName: string; flag: string; from: string; to: string; coins: number };

// Lets the language sheet or the app finish opening. Also the gap after the "streak ended" message
// closes: iOS can't open a Modal while another one is closing.
const SHOW_DELAY_MS = 700;

// When each part happens, in ms from the start
const T_FILL = 500;
const FILL_MS = 1600;
const T_FULL = T_FILL + FILL_MS;
const T_TEXT = T_FULL + 250;
const T_COINS = T_FULL + 600;
const T_BUTTON = T_COINS + COIN_REWARD_MS;
// level-up.mp3 is three rising notes, then a chord at this point: started so
// that the chord lands when the bar is full
const SOUND_CHORD_MS = 550;

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

const GOLD = '#FFC93C';
const GOLD_DARK = '#E0A100';
const CONFETTI_COLORS = [GOLD, '#FFE08A', '#FFB300', '#FFF3C4'];

// The levels shown to users. EX is saved after C2, but shown as C2 (see levelProgress.ts)
const LEVELS = PROFICIENCY_LEVELS.slice(0, PROFICIENCY_LEVELS.indexOf('C2') + 1) as string[];

export const levelUpSound = createCelebrationSound(require('@/assets/sounds/level-up.mp3'));

/** What LevelUpScreen shows for a language moving from one saved level to another. */
export function describeLevelUp(language: LevelLanguage, saved: { from: string; to: string }): LevelUp {
  const from = getFinishedLevel(saved.from);
  const to = getFinishedLevel(saved.to);
  const meta = Object.values(LANGUAGES_META).find((l) => l.code === language.learning_language?.code);
  return {
    languageId: language.id,
    languageName: meta?.name ?? language.learning_language?.name ?? '',
    flag: meta?.flag ?? '',
    from,
    to,
    // For each level, if several were reached at once
    coins: LEVEL_UP_COIN_REWARD * (LEVELS.indexOf(to) - LEVELS.indexOf(from)),
  };
}

/** userProgress after the level-up was seen: without its mark, with its coins. */
export function finishLevelUp(progress: any, levelUp: LevelUp) {
  // As text: the server sends ids as strings, the app may hold numbers
  const isShown = (l: LevelLanguage) => String(l.id) === String(levelUp.languageId) && !!l.level_up_from;
  // Already done, e.g. by a second tap: no more coins
  if (!progress.languages?.some(isShown)) return progress;
  return {
    ...progress,
    coins: (progress.coins || 0) + levelUp.coins,
    languages: progress.languages.map((l: LevelLanguage) => {
      if (!isShown(l)) return l;
      const { level_up_from: _seen, ...rest } = l;
      return rest;
    }),
  };
}

/** Over the tabs: a level-up found by the language sheet, or interrupted by closing the app. */
export default function LevelUpCelebration() {
  const { userProgress, setUserProgress } = useProgress() as unknown as {
    userProgress: { languages?: LevelLanguage[] } | null;
    setUserProgress: (update: (prev: any) => any) => void;
  };
  const { lostStreak, offline } = useStreakLostMessage();
  // Not while a game is open on top of the tabs: it shows its own
  const isFocused = useIsFocused();
  // Nor before the card review's streak celebration
  const { reviewStreak } = useStreak();
  const canShow = isFocused && !lostStreak && !offline && !reviewStreak;

  const language = userProgress?.languages?.find((l) => l.is_current_language);
  const pending = getPendingLevelUp(language);
  const key = pending ? `${language?.id}:${pending.from}:${pending.to}` : null;

  // A copy of what's shown, so nothing changing underneath (e.g. a refresh)
  // can change or close it halfway
  const [shown, setShown] = useState<LevelUp | null>(null);

  useEffect(() => {
    if (!key || !pending || !language || shown || !canShow) return;
    // Loaded now, so it plays on time
    levelUpSound.load();
    const timer = setTimeout(() => setShown(describeLevelUp(language, pending)), SHOW_DELAY_MS);
    return () => clearTimeout(timer);
    // `key` stands for pending and language, which are new objects each render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, shown, canShow]);

  if (!shown) return null;

  const handleContinue = () => {
    setUserProgress((prev) => finishLevelUp(prev, shown));
    setShown(null);
  };

  return <LevelUpScreen levelUp={shown} onContinue={handleContinue} />;
}

type ScreenProps = {
  levelUp: LevelUp;
  onContinue: () => void;
  // Fill the parent instead of opening a Modal, for use inside another Modal:
  // iOS can't show a second one on top
  inline?: boolean;
  // Lets the user's per-game vibration switch apply
  vibrationGame?: 'wordle' | 'wordOfWonders';
};

export function LevelUpScreen({ levelUp, onContinue, inline = false, vibrationGame }: ScreenProps) {
  const { from, to, languageName, flag, coins } = levelUp;
  const { userProfile } = useProfile() as unknown as { userProfile: { first_name?: string | null } | null };
  const cheer = cheerFor(userProfile?.first_name);
  const reducedMotion = useReducedMotion();
  const vibrate = useVibration();
  // CONTINUE works once it's visible, so a tap meant for the sheet
  // underneath can't close this before it's seen
  const [ready, setReady] = useState(false);

  const cat = useSharedValue(0);
  const jump = useSharedValue(0);
  const fill = useSharedValue(0);
  const full = useSharedValue(0);
  const pop = useSharedValue(1);
  const burst = useSharedValue(0);
  const text = useSharedValue(0);
  const button = useSharedValue(0);

  useEffect(() => {
    // With the phone's "reduce motion" on, Reanimated goes straight to the
    // end of each of these, so everything is simply there
    cat.set(withTiming(1, { duration: 350, easing: EASE_OUT }));
    jump.set(withDelay(T_FULL, withSequence(
      withTiming(1, { duration: 220, easing: EASE_OUT }),
      withTiming(0, { duration: 450, easing: Easing.bounce }),
    )));
    fill.set(withDelay(T_FILL, withTiming(1, { duration: FILL_MS, easing: Easing.inOut(Easing.quad) })));
    full.set(withDelay(T_FULL, withTiming(1, { duration: 200, easing: EASE_OUT })));
    pop.set(withDelay(T_FULL, withSequence(
      withTiming(1.08, { duration: 140, easing: EASE_OUT }),
      withTiming(1, { duration: 350, easing: EASE_OUT }),
    )));
    burst.set(withDelay(T_FULL, withTiming(1, { duration: 2000, easing: Easing.linear })));
    text.set(withDelay(T_TEXT, withTiming(1, { duration: 350, easing: EASE_OUT })));
    button.set(withDelay(T_BUTTON, withTiming(1, { duration: 300, easing: EASE_OUT })));

    if (reducedMotion) {
      levelUpSound.play();
      vibrate(40, { type: 'animation', game: vibrationGame });
      const timer = setTimeout(() => setReady(true), 400);
      return () => clearTimeout(timer);
    }

    const timers = [
      setTimeout(() => levelUpSound.play(), T_FULL - SOUND_CHORD_MS),
      setTimeout(() => vibrate(40, { type: 'animation', game: vibrationGame }), T_COINS + COIN_REWARD_MS),
      setTimeout(() => setReady(true), T_BUTTON),
    ];
    const stopVibration = vibrateWhileFilling(vibrate, vibrationGame);
    return () => {
      timers.forEach(clearTimeout);
      stopVibration();
    };
    // Runs once: it's mounted fresh for each level-up
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const catStyle = useAnimatedStyle(() => ({
    opacity: cat.get(),
    transform: [{ translateY: -28 * jump.get() }, { scale: 0.9 + 0.1 * cat.get() }],
  }));
  // Shakes harder the fuller the bar is, and stops dead when it's full
  const barStyle = useAnimatedStyle(() => {
    const t = fill.get();
    const shaking = t > 0 && t < 1;
    return {
      transform: [
        { translateX: shaking ? Math.sin(t * 190) * 5 * t : 0 },
        { translateY: shaking ? Math.cos(t * 150) * 2.5 * t : 0 },
        { scale: pop.get() },
      ],
    };
  });
  // Slides in from the left inside the track, so its round end stays round
  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: `${(fill.get() - 1) * 100}%` }],
    backgroundColor: interpolateColor(full.get(), [0, 1], [GOLD_DARK, GOLD]),
  }));
  const toLabelStyle = useAnimatedStyle(() => ({
    color: interpolateColor(full.get(), [0, 1], ['#8e8e93', GOLD]),
  }));
  const fromLabelStyle = useAnimatedStyle(() => ({
    color: interpolateColor(full.get(), [0, 1], ['#ffffff', '#8e8e93']),
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: text.get(),
    transform: [{ translateY: 16 * (1 - text.get()) }],
  }));
  const buttonStyle = useAnimatedStyle(() => ({
    opacity: button.get(),
    transform: [{ translateY: 16 * (1 - button.get()) }],
  }));

  const dismiss = () => {
    if (ready) onContinue();
  };

  // A Modal is a window of its own: it needs its own provider for
  // SafeAreaView to measure this window and not the app's
  const content = (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <SafeAreaView style={styles.fill} edges={['top', 'bottom', 'left', 'right']} accessibilityViewIsModal>
        {/* Scrolls only if it doesn't fit: small phones, large text */}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          alwaysBounceVertical={false}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={[styles.cat, catStyle]}>
            <Image
              source={require('@/assets/images/cat-smile-no-bg.png')}
              style={styles.catImage}
              resizeMode="contain"
              accessible={false}
              accessibilityIgnoresInvertColors
            />
          </Animated.View>

          <Animated.View
            style={[styles.titleRow, textStyle]}
            accessible
            accessibilityLabel={`Level up! You reached ${to} in ${languageName}. ${cheer}`}
          >
            {!!flag && <Text style={styles.flag} allowFontScaling={false}>{flag}</Text>}
            <Text style={styles.title}>Level Up</Text>
          </Animated.View>

          <Animated.View style={[styles.barRow, barStyle]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Animated.Text style={[styles.level, fromLabelStyle]} allowFontScaling={false}>{from}</Animated.Text>
            <View style={styles.barArea}>
              {!reducedMotion && <Confetti progress={burst} />}
              <View style={styles.track}>
                <Animated.View style={[styles.trackFill, fillStyle]} />
              </View>
            </View>
            <Animated.Text style={[styles.level, toLabelStyle]} allowFontScaling={false}>{to}</Animated.Text>
          </Animated.View>

          <Animated.View style={[styles.texts, textStyle]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Text style={styles.cheer} numberOfLines={2}>{cheer}</Text>
          </Animated.View>
        </ScrollView>

        <View style={styles.bottom}>
          <CoinReward amount={coins} delay={T_COINS} />
          <Animated.View style={buttonStyle}>
            <AllLevels level={to} />
            <TouchableOpacity style={styles.button} onPress={dismiss} disabled={!ready} accessibilityRole="button">
              <Text style={styles.buttonText}>CONTINUE</Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );

  if (inline) {
    return <Animated.View entering={FadeIn.duration(250)} style={styles.overlay}>{content}</Animated.View>;
  }
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={dismiss}>
      {content}
    </Modal>
  );
}

// "Way to Go Matin!", or without a name for guests and users without one.
// The invisible marks around the name keep the "!" at the end when the name is
// written right to left.
function cheerFor(firstName?: string | null) {
  const name = firstName?.trim();
  if (!name || name === DEFAULT_USER_PROFILE.first_name) return 'Way to Go!';
  return `Way to Go \u2068${name}\u2069!`;
}

/**
 * Vibrates without a break while the bar fills, then once more when it's
 * full, as strongly as each platform allows. Returns how to stop it. The
 * user's vibration settings still apply (see useVibration).
 */
function vibrateWhileFilling(vibrate: ReturnType<typeof useVibration>, game: ScreenProps['vibrationGame']): () => void {
  const options = { type: 'animation' as const, game };

  if (Platform.OS !== 'ios') {
    // wait, vibrate, wait, vibrate
    vibrate([T_FILL, FILL_MS, 60, 350], options);
    return () => Vibration.cancel();
  }

  // iOS has no long vibration for apps, only single taps: the heaviest one,
  // over and over, fast enough to feel like one
  let interval: ReturnType<typeof setInterval> | undefined;
  const start = setTimeout(() => {
    interval = setInterval(() => vibrate(40, options), 50);
  }, T_FILL);
  const stop = setTimeout(() => clearInterval(interval), T_FULL);
  return () => {
    clearTimeout(start);
    clearTimeout(stop);
    clearInterval(interval);
  };
}

// One segment per level with its name on top, filled up to and including the one just reached.
function AllLevels({ level }: { level: string }) {
  const reached = LEVELS.indexOf(level);
  return (
    <View style={styles.levels} accessible accessibilityLabel={`Level ${reached + 1} of ${LEVELS.length}`}>
      {LEVELS.map((l, i) => (
        <View key={l} style={styles.levelColumn}>
          <Text style={[styles.levelName, i <= reached && styles.levelNameReached]} allowFontScaling={false}>{l}</Text>
          <View style={[styles.levelSegment, i <= reached && styles.levelSegmentFilled]} />
        </View>
      ))}
    </View>
  );
}

// Thrown out from behind the bar all around, then falling. Fixed values, so it
// looks the same each time; `i * 7 % 5` and the like only spread them.
const CONFETTI = Array.from({ length: 36 }, (_, i) => ({
  angle: (i / 36) * Math.PI * 2 + ((i * 7) % 5) * 0.06,
  reach: 0.5 + ((i * 11) % 8) / 14,
  spin: (i % 2 ? 1 : -1) * (360 + ((i * 53) % 360)),
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
}));

function Confetti({ progress }: { progress: SharedValue<number> }) {
  const { width } = useWindowDimensions();
  const spread = Math.min(width, 480) * 0.5;
  return (
    <View style={styles.confetti} pointerEvents="none">
      {CONFETTI.map((piece, i) => <Piece key={i} {...piece} spread={spread} progress={progress} />)}
    </View>
  );
}

function Piece({ angle, reach, spin, color, spread, progress }: (typeof CONFETTI)[number] & { spread: number; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const t = progress.get();
    const out = 1 - (1 - t) ** 4;
    return {
      opacity: t === 0 ? 0 : interpolate(t, [0, 0.6, 1], [1, 1, 0]),
      transform: [
        { translateX: Math.cos(angle) * spread * reach * out },
        { translateY: Math.sin(angle) * spread * reach * out + 260 * t * t },
        { rotate: `${spin * t}deg` },
      ],
    };
  });
  return <Animated.View style={[styles.piece, { backgroundColor: color }, style]} />;
}

const BAR_HEIGHT = 26;

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 100,
    elevation: 100,
  },
  fill: {
    flex: 1,
    backgroundColor: '#0c0c0e',
  },
  // Lets the confetti fly past its edges
  scroll: {
    flex: 1,
    overflow: 'visible',
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  texts: {
    alignItems: 'center',
  },
  // The smiling cat, 480 × 455
  cat: {
    alignItems: 'center',
    marginBottom: 20,
  },
  catImage: {
    width: 170,
    height: 161,
  },
  // Wraps only if the phone's text size is too large for one line
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: 12,
  },
  flag: {
    fontSize: 44,
    lineHeight: 54,
  },
  title: {
    fontSize: 34,
    fontWeight: '800',
    color: '#fff',
    textAlign: 'center',
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 32,
  },
  level: {
    fontSize: 26,
    fontWeight: '800',
    minWidth: 38,
    textAlign: 'center',
  },
  barArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: {
    alignSelf: 'stretch',
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    overflow: 'hidden',
    backgroundColor: '#3a3a3c',
  },
  trackFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    borderRadius: BAR_HEIGHT / 2,
  },
  confetti: {
    position: 'absolute',
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  piece: {
    position: 'absolute',
    width: 8,
    height: 13,
    borderRadius: 2,
  },
  cheer: {
    fontSize: 24,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
  },
  bottom: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 16,
  },
  levels: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 16,
  },
  levelColumn: {
    flex: 1,
    gap: 6,
  },
  levelName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#8e8e93',
    textAlign: 'center',
  },
  levelNameReached: {
    color: '#fff',
  },
  levelSegment: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#3a3a3c',
  },
  levelSegmentFilled: {
    backgroundColor: PRIMARY_COLOR,
  },
  button: {
    backgroundColor: PRIMARY_COLOR,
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
