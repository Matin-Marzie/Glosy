import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  View,
  Text,
  StyleSheet,
  Pressable,
  Modal,
  Dimensions,
  ScrollView,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeInLeft, FadeInRight } from 'react-native-reanimated';
import { FontAwesome } from '@expo/vector-icons';
import type { WordPopup } from '../../../types/dialogue';
import { findWordTowards } from '@/utils/sentenceWords';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import { useDictionaryContext } from '@/context/DictionaryContext';
import { useVocabularyContext } from '@/context/VocabularyContext';
import { VOCABULARY_ACTIONS } from '@/hooks/useVocabulary';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// How far, or how fast, a swipe goes to the word on that side
const SWIPE_DISTANCE = 50;
const SWIPE_VELOCITY = 600;

interface WordMeaningPopupProps {
  popup: WordPopup;
  onChange: (popup: WordPopup) => void;
  onClose: () => void;
}

// The meaning of a word of a subtitle line. Swiping, or the arrows, go to the
// words next to it in the line.
export const WordMeaningPopup = ({ popup, onChange, onClose }: WordMeaningPopupProps) => {
  const isDark = useColorScheme() === 'dark';
  const { getWordsByWrittenForm } = useDictionaryContext();
  const { userVocabulary, vocabularyDispatch } = useVocabularyContext();
  // The side the shown word came from; none for the one that was tapped
  const [slideFrom, setSlideFrom] = useState<'left' | 'right' | null>(null);

  // The word being added to the vocabulary, or removed from it
  const [savingId, setSavingId] = useState<unknown>(null);

  const { words, index, isRightToLeft } = popup;
  const word = words[index].popup;
  const lineHasLinks = words.some(({ popup: w }) => !!w && w.id !== null);
  const lineHasFullForms = words.some(({ popup: w }) => !!w?.expanded);

  const canGoTo = (side: 'left' | 'right') => findWordTowards(words, index, side, isRightToLeft) !== -1;
  const goTo = (side: 'left' | 'right') => {
    if (!canGoTo(side)) return;
    setSlideFrom(side);
    onChange({ ...popup, index: findWordTowards(words, index, side, isRightToLeft) });
  };

  // Sideways only: moving up or down scrolls the popup. Swiping left brings in
  // the word on the right, and the other way round.
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-20, 20])
    .failOffsetY([-15, 15])
    .onEnd(({ translationX, velocityX }) => {
      if (translationX < -SWIPE_DISTANCE || (translationX < 0 && velocityX < -SWIPE_VELOCITY)) goTo('right');
      else if (translationX > SWIPE_DISTANCE || (translationX > 0 && velocityX > SWIPE_VELOCITY)) goTo('left');
    });

  const renderArrow = (side: 'left' | 'right') => (
    <Pressable
      onPress={() => goTo(side)}
      disabled={!canGoTo(side)}
      style={!canGoTo(side) && styles.disabled}
      hitSlop={12}
      accessibilityLabel={(side === 'right') !== isRightToLeft ? 'Next word' : 'Previous word'}
    >
      <FontAwesome name={side === 'left' ? 'chevron-left' : 'chevron-right'} size={16} color={isDark ? DARK_COLORS.textSecondary : '#666'} />
    </Pressable>
  );

  if (!word) return null;

  // O(1) bucket lookup by written_form instead of scanning the whole
  // dictionary (the lookup normalizes written_form the same way the bucket
  // keys were built, so case/diacritic differences don't cause a miss).
  // Most buckets hold a single entry; when a written_form has homographs
  // (same spelling, different word id - e.g. different meaning or part of
  // speech), disambiguate by id - same pattern as Wordle/WordOfWonders.
  // dictionary.words comes from the Node API, where node-postgres returns
  // bigint columns as strings; word.id comes from reels-service (Python),
  // which serializes it as a JSON number - coerce both sides to compare.
  // A word without a link (no id) isn't looked up: a dictionary word that's
  // only spelled the same could have another meaning.
  const candidates: any[] = word.id === null ? [] : getWordsByWrittenForm(word.written_form);
  const dictionaryEntry = candidates.length > 1
    ? candidates.find((entry: { id: unknown }) => String(entry.id) === String(word.id)) ?? candidates[0]
    : candidates[0];
  const translation = dictionaryEntry?.translations?.join(', ') || 'No translation available';

  // userVocabulary is keyed by the dictionary word's own id, not the reels
  // token's id (same id-source distinction as the translation lookup above)
  // - use the resolved dictionaryEntry, not word.id.
  const isInVocabulary = dictionaryEntry ? !!userVocabulary[dictionaryEntry.id] : false;
  const isSaving = !!dictionaryEntry && savingId === dictionaryEntry.id;

  const changeVocabulary = (type: string) => {
    // The spinner comes first. The change renders every screen that uses the
    // vocabulary, which can take a moment, so it waits two frames: by then the
    // spinner is on the screen.
    setSavingId(dictionaryEntry.id);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      vocabularyDispatch({ type, payload: { wordId: dictionaryEntry.id } });
      setSavingId(null);
    }));
  };

  const handleToggleVocabulary = () => {
    if (!isInVocabulary) {
      changeVocabulary(VOCABULARY_ACTIONS.ADD);
      return;
    }
    // Removing a word also loses its review progress
    Alert.alert(
      'Remove word?',
      `Remove "${word.written_form}" from your vocabulary? Its progress will be lost.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => changeVocabulary(VOCABULARY_ACTIONS.REMOVE) },
      ]
    );
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      {/* A modal is a window of its own on Android, where gestures need their own root */}
      <GestureHandlerRootView style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose}>
          <GestureDetector gesture={swipe}>
            <Pressable style={[styles.popupContainer, isDark && { backgroundColor: DARK_COLORS.surface }]} onPress={(e) => e.stopPropagation()}>
              <ScrollView showsVerticalScrollIndicator={false}>
                <Animated.View
                  key={index}
                  entering={slideFrom ? (slideFrom === 'right' ? FadeInRight : FadeInLeft).duration(200) : undefined}
                >
                  {/* Word header */}
                  <View style={styles.header}>
                    <View style={styles.wordSection}>
                      <Text style={[styles.wordText, isDark && { color: DARK_COLORS.text }]}>{word.written_form}</Text>
                      <Text style={[styles.translationText, isDark && { color: DARK_COLORS.text }]}>{translation}</Text>
                    </View>
                    {/* Add/remove vocabulary button - only for words of the dictionary */}
                    {!!dictionaryEntry && (
                      <Pressable
                        onPress={handleToggleVocabulary}
                        disabled={isSaving}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={isInVocabulary ? 'Remove from Vocabulary' : 'Add to Vocabulary'}
                      >
                        {isSaving ? (
                          <ActivityIndicator size={24} color={PRIMARY_COLOR} />
                        ) : (
                          <FontAwesome name={isInVocabulary ? 'check' : 'plus'} size={24} color={PRIMARY_COLOR} />
                        )}
                      </Pressable>
                    )}
                  </View>

                  {/* Level badge. Like the full form, it keeps its space for the words
                      without one if another word of the line has it, so the popup
                      doesn't change height between words. */}
                  {(!!dictionaryEntry?.level || lineHasLinks) && (
                    <View style={[styles.levelBadge, isDark && { backgroundColor: '#312e81' }, !dictionaryEntry?.level && styles.invisible]}>
                      <Text style={[styles.levelText, isDark && { color: '#c7d2fe' }]}>{dictionaryEntry?.level || ' '}</Text>
                    </View>
                  )}

                  {/* Full form (e.g. "مادر من" for "مادرم") */}
                  {lineHasFullForms && (
                    <View style={[styles.expandedSection, !word.expanded && styles.invisible]}>
                      <Text style={[styles.expandedLabel, isDark && { color: DARK_COLORS.textSecondary }]}>Full form</Text>
                      <Text style={[styles.expandedText, isDark && { color: DARK_COLORS.text }]}>{word.expanded || ' '}</Text>
                    </View>
                  )}
                </Animated.View>
              </ScrollView>

              {words.length > 1 && (
                <View style={styles.navigation}>
                  {renderArrow('left')}
                  {/* The line, with the shown word in color */}
                  <Text
                    style={[
                      styles.sentence,
                      { writingDirection: isRightToLeft ? 'rtl' : 'ltr' },
                      isDark && { color: DARK_COLORS.textSecondary },
                    ]}
                  >
                    {words.map(({ text }, i) => (
                      <React.Fragment key={i}>
                        {i > 0 && ' '}
                        <Text style={i === index && styles.shownWord}>{text}</Text>
                      </React.Fragment>
                    ))}
                  </Text>
                  {renderArrow('right')}
                </View>
              )}
            </Pressable>
          </GestureDetector>
        </Pressable>
      </GestureHandlerRootView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  disabled: { opacity: 0.25 },
  invisible: { opacity: 0 },
  navigation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 4,
  },
  sentence: { flex: 1, fontSize: 16, lineHeight: 24, textAlign: 'center', color: '#666' },
  shownWord: { color: PRIMARY_COLOR, fontWeight: '700' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  popupContainer: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    width: SCREEN_WIDTH - 40,
    maxWidth: 400,
    maxHeight: SCREEN_HEIGHT * 0.7,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  header: {
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  wordSection: {
    flex: 1,
  },
  wordText: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1f2937',
    marginBottom: 4,
  },
  levelBadge: {
    backgroundColor: '#e0e7ff',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 12,
    alignSelf: 'flex-start',
  },
  levelText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4f46e5',
  },
  translationText: {
    fontSize: 16,
    color: '#374151',
    lineHeight: 24,
  },
  expandedSection: {
    marginBottom: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  expandedLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#9ca3af',
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  expandedText: {
    fontSize: 16,
    color: '#374151',
    lineHeight: 24,
  },
});
