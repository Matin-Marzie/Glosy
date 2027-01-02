import React, { forwardRef, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, BackHandler, ActivityIndicator, Platform } from 'react-native';
import {
  BottomSheetBackdrop,
  BottomSheetBackdropProps,
  BottomSheetFlatList,
  BottomSheetModal,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { SlideInLeft, SlideInRight } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import TouchableOpacity from '@/components/TouchableOpacity';
import { DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import type { ReelDictionary } from '@/hooks/useReelDictionary';
import { addSuggestions, splitWords, stripPunctuation, type DictionaryWord } from '@/utils/draftTokens';
import { normalizeWord } from '@/utils/wordNormalizer';
import type { DraftSubtitleLine, DraftToken } from '@/types/createReel';

const MAX_RESULTS = 50;
// Same limit as reels-service's MAX_EXPANDED_LENGTH
const MAX_FULL_FORM_LENGTH = 100;

// How far, or how fast, a swipe goes to the previous or next line
const SWIPE_DISTANCE = 60;
const SWIPE_VELOCITY = 600;

// Leaves sideways swipes to the lines. Kept out of the component: a new array on
// each render makes the sheet rebuild its drag gesture, and a list that appears
// in that same render may then not scroll.
const SHEET_ACTIVE_OFFSET_Y: [number, number] = [-10, 10];
const SHEET_FAIL_OFFSET_X: [number, number] = [-15, 15];

interface LineWordsBottomSheetModalProps {
  lines: DraftSubtitleLine[];
  // The line whose words are shown
  lineId: string | null;
  onChangeLine: (localId: string) => void;
  // The reel's language, whose dictionary is searched
  languageCode: string | null;
  dictionary: ReelDictionary;
  languageName: string;
  isRightToLeft: boolean;
  isDark: boolean;
  onChangeToken: (line: DraftSubtitleLine, position: number, word: DraftToken['word'], expanded?: string) => void;
}

// The words of one subtitle line and the dictionary word each links to. Tapping
// a word opens a dictionary search in the same sheet, to link it to another. A
// word can also get a full form ("برای من" for "برام"), with or without a link.
// Swiping left or right goes to the next or previous line.
export const LineWordsBottomSheetModal = forwardRef<BottomSheetModal, LineWordsBottomSheetModalProps>(
  ({ lines, lineId, onChangeLine, languageCode, dictionary, languageName, isRightToLeft, isDark, onChangeToken }, ref) => {
    const insets = useSafeAreaInsets();
    const snapPoints = useMemo(() => ['75%', '100%'], []);
    const [isOpen, setIsOpen] = useState(false);
    // The word being linked, or null while the line's words are listed
    const [position, setPosition] = useState<number | null>(null);
    const [search, setSearch] = useState('');
    // The word whose full form is being written, and its text so far
    const [fullFormPosition, setFullFormPosition] = useState<number | null>(null);
    const [fullForm, setFullForm] = useState('');
    const { words, translationCode, findWords, isLoading, error, retry } = dictionary;

    const textColor = isDark ? { color: DARK_COLORS.text } : undefined;
    const mutedColor = isDark ? { color: DARK_COLORS.textSecondary } : undefined;
    const divider = isDark ? { borderBottomColor: DARK_COLORS.border } : undefined;
    const direction = isRightToLeft ? styles.rtl : undefined;

    const lineIndex = lines.findIndex((l) => l.localId === lineId);
    const line = lines[lineIndex] ?? null;
    const hasPrevious = lineIndex > 0;
    const hasNext = lineIndex !== -1 && lineIndex < lines.length - 1;

    // The side the shown line came from; none for the one the sheet opened on
    const [slideFrom, setSlideFrom] = useState<'left' | 'right' | null>(null);
    const slideIn = slideFrom
      ? (slideFrom === 'right' ? SlideInRight : SlideInLeft).duration(200)
      : undefined;

    const showPrevious = () => {
      if (!hasPrevious) return;
      setSlideFrom('left');
      onChangeLine(lines[lineIndex - 1].localId);
    };
    const showNext = () => {
      if (!hasNext) return;
      setSlideFrom('right');
      onChangeLine(lines[lineIndex + 1].localId);
    };

    // Sideways only: moving up or down scrolls the words or drags the sheet
    const swipe = Gesture.Pan()
      .runOnJS(true)
      .activeOffsetX([-20, 20])
      .failOffsetY([-15, 15])
      .onEnd(({ translationX, velocityX }) => {
        if (translationX < -SWIPE_DISTANCE || (translationX < 0 && velocityX < -SWIPE_VELOCITY)) showNext();
        else if (translationX > SWIPE_DISTANCE || (translationX > 0 && velocityX > SWIPE_VELOCITY)) showPrevious();
      });

    const lineWords = useMemo(() => (line ? splitWords(line.text) : []), [line]);
    const tokensByPosition = useMemo(
      () => new Map((line && isOpen ? addSuggestions(line, findWords).tokens ?? [] : []).map((t) => [t.position, t])),
      [line, isOpen, findWords]
    );
    const wordsById = useMemo(() => new Map(words.map((word) => [Number(word.id), word])), [words]);

    const dismiss = useCallback(() => {
      if (ref && 'current' in ref) ref.current?.dismiss();
    }, [ref]);

    const handleSheetChange = useCallback((index: number) => {
      setIsOpen(index >= 0);
      if (index < 0) {
        setPosition(null);
        setFullFormPosition(null);
        setSlideFrom(null);
      }
    }, []);

    // The Android back button goes back to the words, then closes the sheet
    useEffect(() => {
      if (!isOpen) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (position !== null) setPosition(null);
        else if (fullFormPosition !== null) setFullFormPosition(null);
        else dismiss();
        return true;
      });
      return () => sub.remove();
    }, [isOpen, position, fullFormPosition, dismiss]);

    // Normalized once per dictionary, and only when a search is opened
    const isSearchOpen = position !== null;
    const searchIndex = useMemo(() => {
      if (!isSearchOpen || !languageCode) return [];
      return words.map((word) => ({
        word,
        form: normalizeWord(word.written_form, languageCode),
        translations: (word.translations ?? []).map((t) => normalizeWord(t, translationCode)),
      }));
    }, [isSearchOpen, words, languageCode, translationCode]);

    // The same word first, then words that start with it, then translations
    const deferredSearch = useDeferredValue(search);
    const results = useMemo(() => {
      const query = normalizeWord(deferredSearch, languageCode ?? '');
      const translationQuery = normalizeWord(deferredSearch, translationCode);
      if (!query) return [];
      const ranked: DictionaryWord[][] = [[], [], []];
      for (const { word, form, translations } of searchIndex) {
        if (form === query) ranked[0].push(word);
        else if (form.startsWith(query)) ranked[1].push(word);
        else if (translations.some((t) => t.includes(translationQuery))) ranked[2].push(word);
      }
      return ranked.flat().slice(0, MAX_RESULTS);
    }, [searchIndex, deferredSearch, languageCode, translationCode]);

    const handleOpenSearch = (nextPosition: number) => {
      setSearch(stripPunctuation(lineWords[nextPosition - 1]));
      setPosition(nextPosition);
      // Coming back from the search isn't a move to another line
      setSlideFrom(null);
    };

    const handleSelect = (word: DraftToken['word']) => {
      if (line && position !== null) onChangeToken(line, position, word);
      setPosition(null);
    };

    const fullFormToken = fullFormPosition !== null ? tokensByPosition.get(fullFormPosition) : null;
    // Starts from the dictionary word, or else the word itself, so only the rest
    // has to be typed. That alone says nothing new, so it can't be saved.
    const getFullFormStart = (wordPosition: number) =>
      tokensByPosition.get(wordPosition)?.word?.written_form ?? stripPunctuation(lineWords[wordPosition - 1] ?? '');
    const canSaveFullForm =
      fullFormPosition !== null && !!fullForm.trim() && fullForm.trim() !== getFullFormStart(fullFormPosition);

    const handleOpenFullForm = (nextPosition: number) => {
      setFullForm(tokensByPosition.get(nextPosition)?.expanded || getFullFormStart(nextPosition));
      setFullFormPosition(nextPosition);
      setSlideFrom(null);
    };

    const handleSaveFullForm = (text: string) => {
      if (line && fullFormPosition !== null) {
        onChangeToken(line, fullFormPosition, fullFormToken?.word ?? null, text);
      }
      setFullFormPosition(null);
    };

    const renderBackdrop = useCallback(
      (props: BottomSheetBackdropProps) => (
        <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} pressBehavior="close" opacity={0.5} />
      ),
      []
    );

    const listPadding = { paddingBottom: insets.bottom + 16 };
    const linkedWord = position !== null ? tokensByPosition.get(position)?.word : null;

    const renderDictionaryState = () => {
      if (isLoading) return <ActivityIndicator style={styles.state} color={PRIMARY_COLOR} />;
      if (error) {
        return (
          <TouchableOpacity style={styles.state} onPress={retry}>
            <Text style={[styles.stateText, mutedColor]}>Could not load the dictionary. Tap to try again.</Text>
          </TouchableOpacity>
        );
      }
      return (
        <Text style={[styles.state, styles.stateText, mutedColor]}>
          {search.trim() ? 'No words found. Try the dictionary form, or a translation.' : 'Type a word to search for'}
        </Text>
      );
    };

    return (
      <BottomSheetModal
        ref={ref}
        index={0}
        snapPoints={snapPoints}
        enableDynamicSizing={false}
        // Keeps the full-height sheet below the status bar
        topInset={insets.top}
        enablePanDownToClose
        keyboardBehavior={Platform.OS === 'ios' ? 'extend' : 'interactive'}
        keyboardBlurBehavior="restore"
        android_keyboardInputMode="adjustResize"
        activeOffsetY={SHEET_ACTIVE_OFFSET_Y}
        failOffsetX={SHEET_FAIL_OFFSET_X}
        onChange={handleSheetChange}
        backdropComponent={renderBackdrop}
        backgroundStyle={isDark ? { backgroundColor: DARK_COLORS.surface } : undefined}
        handleIndicatorStyle={isDark ? { backgroundColor: DARK_COLORS.border } : undefined}
      >
        {fullFormPosition !== null ? (
          <View style={styles.header}>
            <View style={styles.searchTitleRow}>
              <TouchableOpacity onPress={() => setFullFormPosition(null)} accessibilityLabel="Back to the words" hitSlop={10}>
                <Ionicons name="chevron-back" size={24} color={isDark ? DARK_COLORS.text : '#333'} />
              </TouchableOpacity>
              <Text style={[styles.title, styles.searchTitle, textColor]} numberOfLines={1}>
                Full form of {stripPunctuation(lineWords[fullFormPosition - 1] ?? '')}
              </Text>
              {!!fullFormToken?.expanded && (
                <TouchableOpacity onPress={() => handleSaveFullForm('')} hitSlop={10}>
                  <Text style={styles.removeText}>Remove</Text>
                </TouchableOpacity>
              )}
            </View>
            <BottomSheetTextInput
              style={[
                styles.searchInput,
                isRightToLeft && styles.inputRtl,
                isDark && { backgroundColor: DARK_COLORS.background, color: DARK_COLORS.text },
              ]}
              value={fullForm}
              onChangeText={setFullForm}
              maxLength={MAX_FULL_FORM_LENGTH}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => canSaveFullForm && handleSaveFullForm(fullForm.trim())}
            />
            <Text style={[styles.subtitle, mutedColor]}>Viewers see it when they tap the word</Text>
            <TouchableOpacity
              style={[styles.doneButton, !canSaveFullForm && styles.disabled]}
              onPress={() => handleSaveFullForm(fullForm.trim())}
              disabled={!canSaveFullForm}
            >
              <Text style={styles.doneText}>Done</Text>
            </TouchableOpacity>
          </View>
        ) : position === null ? (
          <GestureDetector gesture={swipe}>
            <View style={styles.fill} collapsable={false}>
              <Animated.View key={line?.localId} entering={slideIn} style={styles.fill}>
                <BottomSheetFlatList
                  key="words"
                  data={lineWords}
                  keyExtractor={(_: string, index: number) => `word-${index}`}
                  contentContainerStyle={listPadding}
                  ListHeaderComponent={
                    <View style={styles.header}>
                      <View style={styles.lineNavigation}>
                        <TouchableOpacity
                          onPress={showPrevious}
                          disabled={!hasPrevious}
                          style={!hasPrevious && styles.disabled}
                          accessibilityLabel="Previous line"
                          hitSlop={10}
                        >
                          <Ionicons name="chevron-back" size={22} color={PRIMARY_COLOR} />
                        </TouchableOpacity>
                        <Text style={[styles.title, textColor]}>Line {lineIndex + 1} of {lines.length}</Text>
                        <TouchableOpacity
                          onPress={showNext}
                          disabled={!hasNext}
                          style={!hasNext && styles.disabled}
                          accessibilityLabel="Next line"
                          hitSlop={10}
                        >
                          <Ionicons name="chevron-forward" size={22} color={PRIMARY_COLOR} />
                        </TouchableOpacity>
                      </View>
                      <Text style={[styles.subtitle, styles.centered, mutedColor]}>Tap a word to change its dictionary word</Text>
                    </View>
                  }
                  ListEmptyComponent={
                    <Text style={[styles.state, styles.stateText, mutedColor]}>This line has no words yet</Text>
                  }
                  renderItem={({ item, index }: { item: string; index: number }) => {
                    const token = tokensByPosition.get(index + 1);
                    const linked = token?.word;
                    const isSuggested = !!linked && !!token?.isSuggested;
                    const translations = linked ? wordsById.get(linked.id)?.translations?.join(', ') : null;
                    return (
                      <TouchableOpacity
                        style={[styles.row, divider, direction]}
                        onPress={() => handleOpenSearch(index + 1)}
                        accessibilityRole="button"
                        accessibilityLabel={linked ? `${item}, ${isSuggested ? 'auto-inserted' : 'linked to'} ${linked.written_form}` : `${item}, not linked`}
                      >
                        <Text style={[styles.lineWord, textColor]}>{item}</Text>
                        <View style={[styles.linked, isRightToLeft && styles.linkedRtl]}>
                          <Text style={linked ? [styles.linkedWord, isSuggested && styles.suggested] : [styles.notLinked, mutedColor]}>
                            {linked ? linked.written_form : 'Not linked'}
                            {isSuggested && <Text style={[styles.meaning, mutedColor]}> (auto-inserted)</Text>}
                          </Text>
                          {!!translations && (
                            <Text style={[styles.meaning, mutedColor]} numberOfLines={1}>{translations}</Text>
                          )}
                          {/* Without the dictionary, a word may only seem to have no link */}
                          {(!!linked || !!token?.expanded || (words.length > 0 && !!stripPunctuation(item))) && (
                            <TouchableOpacity
                              onPress={() => handleOpenFullForm(index + 1)}
                              style={styles.fullFormButton}
                              hitSlop={6}
                              accessibilityLabel={token?.expanded ? `Full form: ${token.expanded}. Change it` : `Add the full form of ${item}`}
                            >
                              <Text style={token?.expanded ? [styles.fullForm, textColor] : styles.addFullForm}>
                                {token?.expanded ? `= ${token.expanded}` : '+ Full form'}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                        <Ionicons name={linked ? 'pencil' : 'add'} size={18} color={PRIMARY_COLOR} />
                      </TouchableOpacity>
                    );
                  }}
                />
              </Animated.View>
            </View>
          </GestureDetector>
        ) : (
          <>
            <View style={styles.header}>
              <View style={styles.searchTitleRow}>
                <TouchableOpacity onPress={() => setPosition(null)} accessibilityLabel="Back to the words" hitSlop={10}>
                  <Ionicons name="chevron-back" size={24} color={isDark ? DARK_COLORS.text : '#333'} />
                </TouchableOpacity>
                <Text style={[styles.title, styles.searchTitle, textColor]} numberOfLines={1}>
                  {lineWords[position - 1]}
                </Text>
                {!!linkedWord && (
                  <TouchableOpacity onPress={() => handleSelect(null)} hitSlop={10}>
                    <Text style={styles.removeText}>Remove link</Text>
                  </TouchableOpacity>
                )}
              </View>
              <BottomSheetTextInput
                style={[
                  styles.searchInput,
                  isDark && { backgroundColor: DARK_COLORS.background, color: DARK_COLORS.text },
                ]}
                value={search}
                onChangeText={setSearch}
                placeholder={`Search the ${languageName} dictionary...`}
                placeholderTextColor={isDark ? DARK_COLORS.textMuted : '#999'}
                autoCapitalize="none"
                autoCorrect={false}
                selectTextOnFocus
              />
            </View>
            <BottomSheetFlatList
              key="results"
              data={results}
              keyExtractor={(item: DictionaryWord) => String(item.id)}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={listPadding}
              ListEmptyComponent={renderDictionaryState()}
              renderItem={({ item }: { item: DictionaryWord }) => (
                <TouchableOpacity
                  style={[styles.row, divider, direction]}
                  onPress={() => handleSelect({ id: Number(item.id), written_form: item.written_form })}
                >
                  <View style={[styles.result, isRightToLeft && styles.resultRtl]}>
                    <Text style={[styles.lineWord, textColor]}>{item.written_form}</Text>
                    {!!item.translations?.length && (
                      <Text style={[styles.meaning, mutedColor]} numberOfLines={2}>{item.translations.join(', ')}</Text>
                    )}
                  </View>
                  <Text style={[styles.meaning, mutedColor]}>
                    {[item.part_of_speech, item.level].filter(Boolean).join(' · ')}
                  </Text>
                  {linkedWord?.id === Number(item.id) && (
                    <Ionicons name="checkmark" size={20} color={PRIMARY_COLOR} />
                  )}
                </TouchableOpacity>
              )}
            />
          </>
        )}
      </BottomSheetModal>
    );
  }
);

LineWordsBottomSheetModal.displayName = 'LineWordsBottomSheetModal';

const styles = StyleSheet.create({
  fill: { flex: 1 },
  lineNavigation: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  disabled: { opacity: 0.3 },
  centered: { textAlign: 'center' },
  header: { paddingHorizontal: 16, paddingBottom: 12, gap: 4 },
  title: { fontSize: 18, fontWeight: '700', color: '#333' },
  subtitle: { fontSize: 13, color: '#666' },
  searchTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  searchTitle: { flex: 1 },
  searchInput: {
    height: 46,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
    color: '#333',
    backgroundColor: '#f2f2f2',
  },
  inputRtl: { textAlign: 'right', writingDirection: 'rtl' },
  doneButton: { marginTop: 12, padding: 12, borderRadius: 8, alignItems: 'center', backgroundColor: PRIMARY_COLOR },
  doneText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  fullFormButton: { marginTop: 4 },
  fullForm: { fontSize: 15, color: '#333' },
  addFullForm: { fontSize: 13, color: PRIMARY_COLOR },
  removeText: { color: '#c0392b', fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e0e0e0',
  },
  rtl: { flexDirection: 'row-reverse' },
  lineWord: { fontSize: 17, fontWeight: '600', color: '#333' },
  linked: { flex: 1, alignItems: 'flex-end' },
  linkedRtl: { alignItems: 'flex-start' },
  linkedWord: { fontSize: 16, color: PRIMARY_COLOR, fontWeight: '600' },
  suggested: { opacity: 0.6 },
  notLinked: { fontSize: 14, color: '#999' },
  meaning: { fontSize: 13, color: '#666', fontWeight: '400' },
  result: { flex: 1, alignItems: 'flex-start' },
  resultRtl: { alignItems: 'flex-end' },
  state: { marginTop: 24, paddingHorizontal: 24 },
  stateText: { textAlign: 'center', fontSize: 14, color: '#666' },
});
