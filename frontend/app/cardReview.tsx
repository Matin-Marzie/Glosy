import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Image } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRouter } from 'expo-router';
import { useIsFocused } from 'expo-router/react-navigation';
import { FontAwesome } from '@expo/vector-icons';
import StreakThenLevelUp from '@/components/level/StreakThenLevelUp';
import StreakModal from '@/components/streak/StreakModal';
import BatchReward, { batchRewardSound } from '@/components/review/BatchReward';
import TouchableOpacity from '@/components/TouchableOpacity';
import { REVIEW_RATING_OPTIONS } from '@/components/SR/ReviewFeedbackRow';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS, FLASHCARD_BATCH_SIZE, FLASHCARD_CARD_REWARD, PRIMARY_COLOR } from '@/constants/App';
import { useDictionaryContext } from '@/context/DictionaryContext';
import { useProgress } from '@/context/ProgressContext';
import { useVocabularyContext } from '@/context/VocabularyContext';
import { STORAGE_KEYS, validators } from '@/constants/defaults';
import { usePersistedState } from '@/hooks/usePersistedState';
import { useStreak } from '@/context/StreakContext';
import type { LevelLanguage } from '@/utils/levelProgress';
import { getDueWords, isLearned, scheduleReview, type FsrsVocabEntry } from '@/utils/fsrs';

type DictionaryWord = {
  id: number | string;
  written_form: string;
  translations?: string[] | null;
  part_of_speech?: string | null;
};

type Grade = Parameters<typeof scheduleReview>[1];

// Time until the next review, as shown on the rating buttons: 10m, 4h, 3d, 2mo
function formatInterval(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${(days / 365).toFixed(1)}y`;
}

type Batch = {
  // Word ids still to rate, current one first
  cards: string[];
  // All its cards, rated ones included; 0 when nothing was due
  size: number;
};

// `done`: cards already rated, when it goes on with an unfinished batch
const startBatch = (due: string[], done = 0): Batch => {
  const cards = due.slice(0, FLASHCARD_BATCH_SIZE - done);
  return { cards, size: cards.length > 0 ? done + cards.length : 0 };
};

/**
 * Flashcards for every word due for review: recall it, flip, rate it. They
 * come in batches, each card rated once; finishing one pays coins and XP,
 * shown with an animation after a full batch only. A word due again within
 * minutes (e.g. forgotten) is in a later batch.
 */
export default function CardReviewScreen() {
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const { userVocabulary, isVocabularyLoaded, reviewWord } = useVocabularyContext() as unknown as {
    userVocabulary: Record<string, FsrsVocabEntry>;
    isVocabularyLoaded: boolean;
    reviewWord: (wordId: string, rating: Grade, now?: Date) => void;
  };
  const { dictionary, dictionaryLoading } = useDictionaryContext() as unknown as {
    dictionary: { words?: DictionaryWord[] } | null;
    dictionaryLoading: boolean;
  };

  const wordsById = useMemo(
    () => new Map((dictionary?.words ?? []).map((word) => [String(word.id), word])),
    [dictionary],
  );

  const { userProgress, setUserProgress } = useProgress() as unknown as {
    userProgress: { languages?: LevelLanguage[] } | null;
    setUserProgress: (update: (prev: any) => any) => void;
  };
  const currentLanguage = userProgress?.languages?.find((l) => l.is_current_language);
  // With the code too: a guest's languages have no id
  const language = `${currentLanguage?.id}:${currentLanguage?.learning_language?.code}`;

  // Only the number of rated cards is saved: they're no longer due, so the
  // rest of the batch is simply the next due words
  const { value: saved, setValue: setSaved, isLoaded: isSavedLoaded } = usePersistedState(
    STORAGE_KEYS.FLASHCARD_BATCH, null, validators.flashcardBatch,
  ) as unknown as {
    value: { language: string; done: number } | null;
    setValue: (value: { language: string; done: number }) => void;
    isLoaded: boolean;
  };

  // Taken once per batch, so rating a word doesn't reshuffle its cards
  const [batch, setBatch] = useState<Batch | null>(null);
  const [revealed, setRevealed] = useState(false);
  // Whether the finished batch's reward has played, to show the button after it
  const [isRewardDone, setIsRewardDone] = useState(false);
  // reviewStreak is set while the streak celebration shows. If this screen is
  // closed first, ReviewStreakCelebration shows it over the tabs.
  const { recordWordReviewed, reviewStreak, setReviewStreak } = useStreak();
  const isFocused = useIsFocused();
  const navigation = useNavigation();
  const [isClosing, setIsClosing] = useState(false);
  const [isStreakShown, setIsStreakShown] = useState(false);

  // The screen stays focused until its closing animation ends; this says it
  // when the animation starts
  useEffect(() => (
    navigation.addListener('transitionStart' as never, ((event: { data: { closing: boolean } }) => {
      setIsClosing(event.data.closing);
    }) as never)
  ), [navigation]);

  // Waits a moment, to know whether the screen is being closed. Without that
  // the celebration, and its sound, would start here and again over the tabs.
  const canShowStreak = !!reviewStreak && isFocused && !isClosing;
  useEffect(() => {
    if (!canShowStreak) {
      setIsStreakShown(false);
      return;
    }
    const timer = setTimeout(() => setIsStreakShown(true), STREAK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [canShowStreak]);
  const showStreak = canShowStreak && isStreakShown;

  // Loaded while the cards are reviewed, so it plays on time
  useEffect(() => {
    batchRewardSound.load();
  }, []);

  const findDue = () => getDueWords(userVocabulary).map((w) => w.wordId).filter((id) => wordsById.has(id));

  useEffect(() => {
    if (batch || !isVocabularyLoaded || !isSavedLoaded || wordsById.size === 0) return;
    setBatch(startBatch(findDue(), saved?.language === language ? saved.done : 0));
    // findDue is new each render; it reads these
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch, isVocabularyLoaded, isSavedLoaded, wordsById, userVocabulary]);

  // Every word due now, in this batch or not: a rated word leaves it until
  // it's due again
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const dueLeft = useMemo(() => findDue().length, [batch, wordsById, userVocabulary]);

  const wordId = batch?.cards[0];
  const word = wordId ? wordsById.get(wordId) : undefined;
  const entry = wordId ? userVocabulary[wordId] : undefined;

  // When each rating would bring the word back, if it does
  const intervals = useMemo(() => {
    if (!revealed) return null;
    const now = new Date();
    return REVIEW_RATING_OPTIONS.map(({ rating }) => {
      const result = scheduleReview(entry, rating as Grade, now);
      return isLearned(result) ? 'Learned' : formatInterval(new Date(result.next_review_at).getTime() - now.getTime());
    });
  }, [revealed, entry]);

  const handleRate = (rating: Grade) => {
    if (!batch || !wordId) return;
    reviewWord(wordId, rating);
    const extension = recordWordReviewed(wordId);
    if (extension) setReviewStreak(extension);
    const cards = batch.cards.slice(1);
    setBatch({ ...batch, cards });
    setSaved({ language, done: cards.length > 0 ? batch.size - cards.length : 0 });
    setRevealed(false);

    // Paid with the last card and not on Continue, so leaving from the reward
    // screen doesn't lose it
    if (cards.length === 0) {
      const reward = batch.size * FLASHCARD_CARD_REWARD;
      setUserProgress((prev) => ({
        ...prev,
        coins: (prev.coins || 0) + reward,
        languages: prev.languages?.map((l: any) => (
          l.is_current_language ? { ...l, experience: (l.experience || 0) + reward } : l
        )),
      }));
    }
  };

  const textColor = isDark && { color: DARK_COLORS.text };
  const secondaryColor = isDark && { color: DARK_COLORS.textSecondary };

  const dueLeftMessage = dueLeft > 0
    ? `${dueLeft} due ${dueLeft === 1 ? 'word' : 'words'} left`
    : 'No more words are due right now.';

  // The button after a batch: the next one, or leave when nothing is due
  const finishBatch = () => {
    if (!batch?.size || dueLeft === 0) {
      router.back();
      return;
    }
    setIsRewardDone(false);
    setBatch(startBatch(findDue()));
  };

  let content;
  if (!batch) {
    const isLoading = !isVocabularyLoaded || dictionaryLoading || wordsById.size > 0;
    content = (
      <View style={styles.centered}>
        {isLoading
          ? <ActivityIndicator size="large" color={PRIMARY_COLOR} />
          : <Text style={[styles.message, secondaryColor]}>Your words couldn't be loaded. Check your connection and try again.</Text>}
      </View>
    );
  } else if (!word && batch.size < FLASHCARD_BATCH_SIZE) {
    // Nothing was due, or fewer cards than a full batch: no reward animation
    let title = 'Nothing to review';
    let message = 'None of your words are due right now.';
    if (batch.size > 0) {
      title = dueLeft > 0 ? 'Nice work!' : 'All done!';
      message = dueLeftMessage;
    }
    content = (
      <>
        <View style={styles.centered}>
          <FontAwesome name="check-circle" size={64} color={PRIMARY_COLOR} />
          <Text style={[styles.doneTitle, textColor]}>{title}</Text>
          <Text style={[styles.message, secondaryColor]}>{message}</Text>
        </View>
        <TouchableOpacity style={styles.primaryButton} onPress={finishBatch} accessibilityRole="button">
          <Text style={styles.primaryButtonText}>{batch.size > 0 && dueLeft > 0 ? 'Continue' : 'Done'}</Text>
        </TouchableOpacity>
      </>
    );
  } else if (!word && reviewStreak) {
    // The reward plays once the streak celebration on top is closed
    content = null;
  } else if (!word) {
    content = (
      <>
        <View style={styles.centered}>
          <Image source={require('@/assets/images/cat-smile-no-bg.png')} style={styles.cat} resizeMode="contain" />
          <Text style={[styles.doneTitle, textColor]}>{dueLeft > 0 ? 'Nice work!' : 'All done!'}</Text>
          <Text style={[styles.message, secondaryColor]}>
            {dueLeftMessage}
          </Text>
        </View>
        <BatchReward amount={batch.size * FLASHCARD_CARD_REWARD} onDone={() => setIsRewardDone(true)} />
        {/* Its space is kept, so nothing moves when the button appears */}
        <View style={styles.buttonSpace}>
          {isRewardDone && (
            <Animated.View entering={FadeIn.duration(250)}>
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={finishBatch}
                accessibilityRole="button"
              >
                <Text style={styles.primaryButtonText}>{dueLeft > 0 ? 'Continue' : 'Done'}</Text>
              </TouchableOpacity>
            </Animated.View>
          )}
        </View>
      </>
    );
  } else {
    content = (
      <>
        <View style={styles.progressRow}>
          <Text style={[styles.progressText, secondaryColor]}>{batch.size - batch.cards.length + 1}/{batch.size}</Text>
          <Text style={[styles.progressText, secondaryColor]}>{dueLeft} due {dueLeft === 1 ? 'word' : 'words'} left</Text>
        </View>
        <TouchableOpacity
          style={[styles.card, isDark && { backgroundColor: DARK_COLORS.surface, borderColor: DARK_COLORS.border }]}
          activeOpacity={0.9}
          disabled={revealed}
          onPress={() => setRevealed(true)}
        >
          <Text style={[styles.word, textColor]}>{word.written_form}</Text>
          {revealed && (
            <>
              <View style={[styles.divider, isDark && { backgroundColor: DARK_COLORS.border }]} />
              <Text style={[styles.translation, textColor]}>{word.translations?.join(', ') || 'No translation available'}</Text>
              {!!word.part_of_speech && <Text style={[styles.partOfSpeech, secondaryColor]}>{word.part_of_speech}</Text>}
            </>
          )}
        </TouchableOpacity>
        {revealed ? (
          <View style={styles.ratingRow}>
            {REVIEW_RATING_OPTIONS.map(({ label, rating, color }, i) => (
              <TouchableOpacity
                key={label}
                style={[styles.ratingButton, { backgroundColor: color }]}
                onPress={() => handleRate(rating as Grade)}
                accessibilityRole="button"
                accessibilityLabel={intervals?.[i] === 'Learned' ? `${label}, learned` : `${label}, next review in ${intervals?.[i]}`}
              >
                <Text style={styles.ratingLabel}>{label}</Text>
                <Text style={styles.ratingInterval}>{intervals?.[i]}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <TouchableOpacity style={styles.primaryButton} onPress={() => setRevealed(true)} accessibilityRole="button">
            <Text style={styles.primaryButtonText}>Show answer</Text>
          </TouchableOpacity>
        )}
      </>
    );
  }

  return (
    <SafeAreaView edges={['bottom']} style={[styles.container, isDark && { backgroundColor: DARK_COLORS.background }]}>
      {content}
      <StreakModal visible={showStreak} onClose={() => setReviewStreak(null)}>
        <StreakThenLevelUp extension={showStreak ? reviewStreak : null} onContinue={() => setReviewStreak(null)} />
      </StreakModal>
    </SafeAreaView>
  );
}

const BUTTON_HEIGHT = 56;
// Between the rating that extends the streak and its celebration
const STREAK_DELAY_MS = 400;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 16,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  progressText: {
    fontSize: 14,
    color: '#666',
  },
  card: {
    flex: 1,
    marginVertical: 16,
    padding: 24,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#f7f9fc',
  },
  word: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#111827',
    textAlign: 'center',
  },
  divider: {
    alignSelf: 'stretch',
    height: 1,
    marginVertical: 24,
    backgroundColor: '#e5e7eb',
  },
  translation: {
    fontSize: 22,
    color: '#333',
    textAlign: 'center',
  },
  partOfSpeech: {
    marginTop: 8,
    fontSize: 14,
    color: '#666',
  },
  ratingRow: {
    flexDirection: 'row',
    gap: 8,
  },
  ratingButton: {
    flex: 1,
    height: BUTTON_HEIGHT,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ratingLabel: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  ratingInterval: {
    color: '#fff',
    fontSize: 12,
  },
  buttonSpace: {
    height: BUTTON_HEIGHT,
  },
  primaryButton: {
    height: BUTTON_HEIGHT,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: PRIMARY_COLOR,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  cat: {
    width: 140,
    height: 140,
  },
  doneTitle: {
    marginTop: 16,
    fontSize: 24,
    fontWeight: 'bold',
    color: '#111827',
  },
  message: {
    marginTop: 8,
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
});
