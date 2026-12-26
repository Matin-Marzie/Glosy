import React from 'react';
import { Modal, View, Text, Image, StyleSheet } from 'react-native';
import TouchableOpacity from '@/components/TouchableOpacity';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS, PRIMARY_COLOR, STREAK_REVIEW_WORDS } from '@/constants/App';
import { useStreak } from '@/context/StreakContext';
import { useAuth } from '@/context/AuthContext';
import { OFFLINE_LOST_TEXT } from '@/components/streak/syncMessages';

/** What the message is about, both null while there's nothing to show. */
export function useStreakLostMessage() {
  const { lostStreak, unseenCutStreak } = useStreak();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const offline = !lostStreak && !isAuthLoading && isAuthenticated ? unseenCutStreak : null;
  return { lostStreak, offline };
}

/**
 * "Your 10 day streak ended": shown once per lost streak, for two reasons:
 * - a day was missed (streaks of at least LOST_STREAK_MIN_LENGTH days), the
 *   first time the app is opened after it ended;
 * - signed in, offline too long: games not synced within STREAK_SYNC_DAYS
 *   stopped counting and cut the streak (for a guest that's the 7-day cap,
 *   which the activity sheet and the celebration already explain).
 * StreakContext decides when; this only shows it and marks it seen when
 * closed.
 */
export default function StreakLostModal() {
  const isDark = useColorScheme() === 'dark';
  const { dismissLostStreak, dismissCutStreak } = useStreak();
  const { lostStreak, offline } = useStreakLostMessage();
  if (!lostStreak && !offline) return null;

  const length = offline ? offline.length : lostStreak!.length;
  const wasBest = !offline && lostStreak!.length >= lostStreak!.longest;
  const dismiss = offline ? dismissCutStreak : dismissLostStreak;
  const text = isDark ? DARK_COLORS.text : '#222';
  const secondary = isDark ? DARK_COLORS.textSecondary : '#666';

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <View style={styles.backdrop}>
        <View
          style={[styles.card, isDark && { backgroundColor: DARK_COLORS.surface }]}
          accessibilityViewIsModal
        >
          <Image
            source={require('@/assets/images/cat-sad.png')}
            style={styles.cat}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />

          <Text style={[styles.title, { color: text }]}>
            Your {length} day streak ended
          </Text>

          <Text style={[styles.best, { color: wasBest ? PRIMARY_COLOR : secondary }]}>
            {offline
              ? `Your streak is now ${offline.current} ${offline.current === 1 ? 'day' : 'days'}`
              : wasBest
                ? 'That was your best streak!'
                : `Your best: ${lostStreak!.longest} days`}
          </Text>

          <Text style={[styles.message, { color: secondary }]}>
            {offline
              ? OFFLINE_LOST_TEXT
              : `Every streak starts with one day. Finish a game or review ${STREAK_REVIEW_WORDS} words today to start a new one!`}
          </Text>

          <TouchableOpacity style={styles.button} onPress={dismiss}>
            <Text style={styles.buttonText}>OK</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 20,
    alignItems: 'center',
  },
  // The sad cat, 450 × 480
  cat: {
    width: 135,
    height: 144,
    marginBottom: 14,
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 6,
  },
  best: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 14,
  },
  message: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 22,
  },
  button: {
    alignSelf: 'stretch',
    backgroundColor: PRIMARY_COLOR,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
