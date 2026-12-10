import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Pressable, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { useVideoPlayer } from 'expo-video';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import { explainLetter, useLetters, type Letter } from '@/hooks/useLetters';
import { useDictionaryContext } from '@/context/DictionaryContext';
import { useVocabularyContext } from '@/context/VocabularyContext';
import { VOCABULARY_ACTIONS } from '@/hooks/useVocabulary';
import LetterGlyph from '@/components/letters/LetterGlyph';
import { findExampleWords, type DictionaryWord } from '@/utils/letterExamples';

const TYPE_LABELS: Record<string, string> = {
  consonant: 'Consonant',
  vowel: 'Vowel',
  short_vowel: 'Short vowel',
  long_vowel: 'Long vowel',
  sign: 'Sign',
};

// Labels for metadata.forms, in the order they're stored.
const FARSI_FORM_LABELS = ['Alone', 'Start', 'Middle', 'End'];
const CASE_FORM_LABELS = ['Capital', 'Small', 'Word end'];

export default function LetterDetailScreen() {
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { letters, loading, error, languageCode, nativeCode, isRTL, isNativeRTL } = useLetters();
  const { dictionary } = useDictionaryContext() as { dictionary: { language_code?: string; words?: DictionaryWord[] } | null };

  // The API returns letters in alphabet order, which prev/next follows.
  const index = letters.findIndex((l) => String(l.id) === String(id));
  const letter: Letter | undefined = letters[index];
  const prev = index > 0 ? letters[index - 1] : undefined;
  const next = index >= 0 && index < letters.length - 1 ? letters[index + 1] : undefined;

  const info = letter?.metadata ?? {};
  // Name, sound and tip written for the learner's native language.
  const local = explainLetter(letter, nativeCode);
  const formLabels = languageCode === 'fa' ? FARSI_FORM_LABELS : CASE_FORM_LABELS;
  // Letters of a language with the same IPA sound the same (ت/ط, س/ص/ث, ...).
  const sameSound = info.ipa ? letters.filter((l) => l !== letter && l.metadata?.ipa === info.ipa) : [];

  // Only use the dictionary if it's the one for this language (it may still
  // be loading after a language switch).
  const words = dictionary?.language_code === languageCode ? dictionary?.words : undefined;
  const examples = useMemo(() => findExampleWords(languageCode, letter, words), [languageCode, letter, words]);

  // expo-video plays audio-only sources too, so letter sounds need no extra native module.
  const player = useVideoPlayer(letter?.audio_url ?? null, (p) => {
    p.loop = false;
  });
  const [isPlaying, setIsPlaying] = useState(false);
  useEffect(() => {
    const sub = player.addListener('playingChange', ({ isPlaying: playing }) => setIsPlaying(playing));
    return () => sub.remove();
  }, [player]);
  const play = useCallback(() => {
    if (!letter?.audio_url) return;
    player.replay();
  }, [player, letter?.audio_url]);

  // Adds/removes the letter's own dictionary word in the user's vocabulary -
  // through the same dispatch as everywhere else, so it syncs to the backend.
  // Removing drops the word's review history, so it asks first.
  const { userVocabulary, vocabularyDispatch } = useVocabularyContext();
  const isInVocabulary = letter?.word_id != null && !!(userVocabulary as Record<string, unknown> | undefined)?.[letter.word_id];
  const toggleVocabulary = useCallback(() => {
    const wordId = letter?.word_id;
    if (wordId == null) return;
    if (!isInVocabulary) {
      vocabularyDispatch({ type: VOCABULARY_ACTIONS.ADD, payload: { wordId } });
      return;
    }
    Alert.alert('Remove letter?', `Remove ${local.name ?? letter?.letter_sign} from your vocabulary? Its progress will be lost.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => vocabularyDispatch({ type: VOCABULARY_ACTIONS.REMOVE, payload: { wordId } }) },
    ]);
  }, [letter, local.name, isInVocabulary, vocabularyDispatch]);

  // replace, not push: stepping through the alphabet shouldn't pile up screens.
  const goTo = useCallback(
    (target: Letter) => router.replace({ pathname: '/letters/[id]', params: { id: String(target.id) } }),
    [router]
  );

  const text = isDark ? { color: DARK_COLORS.text } : null;
  const subText = isDark ? { color: DARK_COLORS.textSecondary } : null;
  const card = isDark ? { backgroundColor: DARK_COLORS.surface, borderColor: DARK_COLORS.border } : null;
  const rtlText = isRTL ? styles.rtlText : null;

  if (loading || error || !letter) {
    return (
      <SafeAreaView edges={['bottom']} style={[styles.container, styles.centered, isDark && { backgroundColor: DARK_COLORS.background }]}>
        <Stack.Screen options={{ title: '' }} />
        {loading ? (
          <ActivityIndicator size="large" color={PRIMARY_COLOR} />
        ) : (
          <Text style={[styles.emptyText, text]}>{error || 'This letter could not be found.'}</Text>
        )}
      </SafeAreaView>
    );
  }

  const metadata: [string, string][] = [
    ['Type', TYPE_LABELS[letter.type] ?? letter.type],
    ['Position', `${index + 1} of ${letters.length}`],
  ];

  return (
    <SafeAreaView edges={['bottom']} style={[styles.container, isDark && { backgroundColor: DARK_COLORS.background }]}>
      <Stack.Screen options={{ title: local.name ?? letter.letter_sign }} />
      <ScrollView contentContainerStyle={styles.content}>
        {/* Hero: the letter, its name and its sound */}
        <View style={[styles.hero, card]}>
          <Pressable onPress={play} disabled={!letter.audio_url} accessibilityRole="button" accessibilityLabel="Play the sound">
            <LetterGlyph
              letter={letter}
              fontSize={88}
              color={isDark ? DARK_COLORS.text : '#111827'}
              style={styles.heroSign}
              fit
            />
          </Pressable>
          {!!local.name && (
            <Text style={[styles.heroName, subText]}>
              {local.name}
              {info.name && info.name !== local.name ? `  ·  ${info.name}` : ''}
            </Text>
          )}
          <View style={styles.chips}>
            <View style={[styles.chip, letter.type !== 'consonant' && styles.chipVowel]}>
              <Text style={[styles.chipText, letter.type !== 'consonant' && styles.chipTextVowel]}>{TYPE_LABELS[letter.type] ?? letter.type}</Text>
            </View>
          </View>
          <View style={styles.actions}>
            {letter.word_id != null && (
              <Pressable
                onPress={toggleVocabulary}
                style={({ pressed }) => [styles.addButton, isInVocabulary && styles.addButtonDone, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityLabel={isInVocabulary ? 'Remove from vocabulary' : 'Add to vocabulary'}
              >
                <FontAwesome name={isInVocabulary ? 'check' : 'plus'} size={14} color={PRIMARY_COLOR} />
                <Text style={styles.addText}>{isInVocabulary ? 'Added' : 'Add'}</Text>
              </Pressable>
            )}
            {letter.audio_url ? (
              <Pressable
                onPress={play}
                style={({ pressed }) => [styles.playButton, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityLabel="Play the sound"
              >
                <FontAwesome name={isPlaying ? 'volume-up' : 'play'} size={16} color="#fff" />
                <Text style={styles.playText}>{isPlaying ? 'Playing' : 'Listen'}</Text>
              </Pressable>
            ) : (
              <Text style={[styles.noAudio, subText]}>No recording yet</Text>
            )}
          </View>
        </View>

        {/* Sound */}
        {!!(local.transliteration || info.ipa || local.sound_hint) && (
          <Section title="Sound" isDark={isDark}>
            <View style={[styles.card, card]}>
              {!!local.transliteration && <Row label="In your alphabet" value={local.transliteration} isDark={isDark} />}
              {!!info.ipa && <Row label="IPA" value={`/${info.ipa}/`} isDark={isDark} />}
              {!!local.sound_hint && <Row label="Sounds like" value={local.sound_hint} isDark={isDark} last />}
            </View>
          </Section>
        )}

        {/* Written forms */}
        {!!info.forms?.length && (
          <Section title={languageCode === 'fa' ? 'Shapes in a word' : 'Forms'} isDark={isDark}>
            <View style={[styles.formsRow, isRTL && styles.rowRTL]}>
              {info.forms.map((form, i) => (
                <View key={i} style={[styles.formCard, card]}>
                  <Text style={[styles.formText, text]}>{form}</Text>
                  <Text style={[styles.formLabel, subText]}>{formLabels[i]}</Text>
                </View>
              ))}
            </View>
          </Section>
        )}

        {!!local.note && (
          <View style={[styles.note, isDark && { backgroundColor: '#15292b', borderColor: '#1f4447' }]}>
            <FontAwesome name="lightbulb-o" size={16} color={PRIMARY_COLOR} style={{ marginTop: 1 }} />
            <Text style={[styles.noteText, text, isNativeRTL && styles.rtlParagraph]}>{local.note}</Text>
          </View>
        )}

        {/* Same sound, different letter */}
        {sameSound.length > 0 && (
          <Section title="Same sound as" isDark={isDark}>
            <View style={[styles.chipsWrap, isRTL && styles.rowRTL]}>
              {sameSound.map((l) => (
                <Pressable
                  key={l.id}
                  onPress={() => goTo(l)}
                  style={({ pressed }) => [styles.letterChip, card, pressed && { opacity: 0.6 }]}
                >
                  <LetterGlyph letter={l} fontSize={24} color={isDark ? DARK_COLORS.text : '#111827'} style={styles.letterChipSign} />
                  <Text style={[styles.letterChipName, subText]}>{explainLetter(l, nativeCode).name ?? ''}</Text>
                </Pressable>
              ))}
            </View>
          </Section>
        )}

        {/* Example words from the dictionary */}
        <Section title="Example words" isDark={isDark}>
          {!words ? (
            <Text style={[styles.emptyText, subText]}>The dictionary is still loading.</Text>
          ) : examples.length === 0 ? (
            <Text style={[styles.emptyText, subText]}>No example words in the dictionary yet.</Text>
          ) : (
            <View style={[styles.card, card]}>
              {examples.map((w, i) => (
                <View key={w.id} style={[styles.exampleRow, i === examples.length - 1 && styles.rowLast, isDark && { borderColor: DARK_COLORS.border }]}>
                  <Text style={[styles.exampleWord, text, rtlText]}>{w.written_form}</Text>
                  <Text style={[styles.exampleTranslation, subText]} numberOfLines={1}>
                    {w.translations?.length ? w.translations.join(', ') : '-'}
                  </Text>
                  {!!w.level && w.level !== 'N' && <Text style={styles.levelBadge}>{w.level}</Text>}
                </View>
              ))}
            </View>
          )}
        </Section>

        {/* The letter's type and place in the alphabet */}
        <Section title="Details" isDark={isDark}>
          <View style={[styles.card, card]}>
            {metadata.map(([label, value], i) => (
              <Row key={label} label={label} value={value} isDark={isDark} last={i === metadata.length - 1} />
            ))}
          </View>
        </Section>
      </ScrollView>

      {/* Step through the alphabet */}
      <View style={[styles.footer, isDark && { backgroundColor: DARK_COLORS.background, borderColor: DARK_COLORS.border }]}>
        <NavButton letter={prev} direction="prev" onPress={goTo} isDark={isDark} nativeCode={nativeCode} />
        <NavButton letter={next} direction="next" onPress={goTo} isDark={isDark} nativeCode={nativeCode} />
      </View>
    </SafeAreaView>
  );
}

function Section({ title, isDark, children }: { title: string; isDark: boolean; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, isDark && { color: DARK_COLORS.textSecondary }]}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ label, value, isDark, last }: { label: string; value: string; isDark: boolean; last?: boolean }) {
  return (
    <View style={[styles.row, last && styles.rowLast, isDark && { borderColor: DARK_COLORS.border }]}>
      <Text style={[styles.rowLabel, isDark && { color: DARK_COLORS.textSecondary }]}>{label}</Text>
      <Text style={[styles.rowValue, isDark && { color: DARK_COLORS.text }]} selectable>
        {value}
      </Text>
    </View>
  );
}

function NavButton({
  letter,
  direction,
  onPress,
  isDark,
  nativeCode,
}: {
  letter?: Letter;
  direction: 'prev' | 'next';
  onPress: (letter: Letter) => void;
  isDark: boolean;
  nativeCode?: string;
}) {
  if (!letter) return <View style={styles.navButton} />;
  const isNext = direction === 'next';
  return (
    <Pressable
      onPress={() => onPress(letter)}
      style={({ pressed }) => [styles.navButton, isNext && styles.navButtonNext, pressed && { opacity: 0.6 }]}
      accessibilityRole="button"
      accessibilityLabel={isNext ? 'Next letter' : 'Previous letter'}
    >
      {!isNext && <FontAwesome name="chevron-left" size={12} color={PRIMARY_COLOR} />}
      <LetterGlyph letter={letter} fontSize={22} color={isDark ? DARK_COLORS.text : '#111827'} style={styles.navSign} />
      <Text style={[styles.navName, isDark && { color: DARK_COLORS.textSecondary }]} numberOfLines={1}>
        {explainLetter(letter, nativeCode).name ?? ''}
      </Text>
      {isNext && <FontAwesome name="chevron-right" size={12} color={PRIMARY_COLOR} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    padding: 16,
    paddingBottom: 24,
  },
  emptyText: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    paddingVertical: 8,
  },
  hero: {
    alignItems: 'center',
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: '#fff',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e5e7eb',
  },
  heroSign: {
    fontSize: 88,
    lineHeight: 130,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  heroName: {
    fontSize: 17,
    fontWeight: '600',
    color: '#374151',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
  },
  chipVowel: {
    backgroundColor: '#dff1f2',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  chipTextVowel: {
    color: PRIMARY_COLOR,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: PRIMARY_COLOR,
  },
  addButtonDone: {
    backgroundColor: '#dff1f2',
    borderColor: '#dff1f2',
  },
  addText: {
    color: PRIMARY_COLOR,
    fontSize: 15,
    fontWeight: '700',
  },
  playButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: PRIMARY_COLOR,
  },
  playText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  noAudio: {
    fontSize: 13,
    color: '#9ca3af',
  },
  section: {
    marginTop: 20,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#6b7280',
    textTransform: 'uppercase',
    marginBottom: 8,
    marginLeft: 2,
  },
  card: {
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e5e7eb',
    paddingHorizontal: 14,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#e5e7eb',
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowRTL: {
    flexDirection: 'row-reverse',
  },
  rowLabel: {
    fontSize: 14,
    color: '#6b7280',
  },
  rowValue: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    textAlign: 'right',
  },
  formsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  formCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e5e7eb',
  },
  formText: {
    fontSize: 32,
    lineHeight: 52,
    color: '#111827',
  },
  formLabel: {
    fontSize: 11,
    color: '#6b7280',
    marginTop: 2,
  },
  note: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#eef8f8',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#bfe3e5',
  },
  noteText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: '#1f2937',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  letterChip: {
    alignItems: 'center',
    minWidth: 64,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e5e7eb',
  },
  letterChipSign: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
  },
  letterChipName: {
    fontSize: 11,
    color: '#6b7280',
  },
  exampleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#e5e7eb',
  },
  exampleWord: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
    minWidth: 80,
  },
  exampleTranslation: {
    flex: 1,
    fontSize: 14,
    color: '#6b7280',
  },
  levelBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: PRIMARY_COLOR,
  },
  rtlText: {
    writingDirection: 'rtl',
  },
  rtlParagraph: {
    writingDirection: 'rtl',
    textAlign: 'right',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: '#e5e7eb',
    backgroundColor: '#fff',
  },
  navButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  navButtonNext: {
    justifyContent: 'flex-end',
  },
  navSign: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111827',
  },
  navName: {
    fontSize: 13,
    color: '#6b7280',
    flexShrink: 1,
  },
});
