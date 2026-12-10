import { useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, SectionList, ActivityIndicator, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import { explainLetter, useLetters, type Letter } from '@/hooks/useLetters';
import { useVocabularyContext } from '@/context/VocabularyContext';
import { wordProgress, type FsrsVocabEntry } from '@/utils/fsrs';
import LetterGlyph from '@/components/letters/LetterGlyph';

const LETTERS_PER_ROW = 4;
// A letter counts as mastered at 14 days of stability, sooner than a word
// (90 days by default) - letters are few and seen constantly.
const LETTER_MASTERED_DAYS = 14;

const chunk = <T,>(items: T[]): T[][] => {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += LETTERS_PER_ROW) rows.push(items.slice(i, i + LETTERS_PER_ROW));
  return rows;
};

export default function LettersScreen() {
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const { letters, loading, error, languageCode, nativeCode, isRTL } = useLetters();
  // Untyped JS context: a map of word id -> FSRS entry.
  const userVocabulary = useVocabularyContext().userVocabulary as Record<string, FsrsVocabEntry> | undefined;

  // Letters come in alphabet order from the API; each one's metadata.section
  // says which group it's shown in. SectionList has no grid support, so each
  // section's letters are chunked into fixed-size rows by hand.
  const sections = useMemo(() => {
    const of = (key: string) => chunk(letters.filter((l) => (l.metadata?.section ?? 'alphabet') === key));
    return [
      { title: 'Alphabet', data: of('alphabet') },
      { title: 'Vowel signs', data: of('vowel_signs') },
      { title: 'Extra', data: of('extra') },
    ].filter((s) => s.data.length > 0);
  }, [letters]);

  const openLetter = useCallback(
    (letter: Letter) =>
      router.push({
        pathname: '/letters/[id]',
        params: { id: String(letter.id) },
      }),
    [router],
  );

  const renderItem = useCallback(
    ({ item: row }: { item: Letter[] }) => (
      <View style={[styles.row, isRTL && styles.rowRTL]}>
        {row.map((letter) => {
          const name = explainLetter(letter, nativeCode).name;
          const progress = wordProgress(letter.word_id != null ? userVocabulary?.[letter.word_id] : undefined, undefined, LETTER_MASTERED_DAYS);
          return (
            <Pressable
              key={letter.id}
              onPress={() => openLetter(letter)}
              accessibilityRole="button"
              accessibilityLabel={name ? `${name}, ${letter.letter_sign}` : letter.letter_sign}
              style={({ pressed }) => [
                styles.letterCard,
                isDark && { backgroundColor: DARK_COLORS.surface, borderColor: DARK_COLORS.border },
                pressed && styles.letterCardPressed,
              ]}
            >
              <LetterGlyph letter={letter} fontSize={28} color={isDark ? DARK_COLORS.text : '#111827'} style={styles.letterSign} fit />
              {!!letter.audio_url && (
                <FontAwesome name="volume-up" size={10} color={isDark ? DARK_COLORS.textMuted : '#9ca3af'} style={styles.audioBadge} />
              )}
              {!!name && (
                <Text style={[styles.letterName, isDark && { color: DARK_COLORS.textSecondary }]} numberOfLines={1}>
                  {name}
                </Text>
              )}
              {/* How well the letter's word is known (0 if it's not in the vocabulary) */}
              <View style={[styles.progressTrack, isDark && { backgroundColor: DARK_COLORS.border }]}>
                <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
              </View>
            </Pressable>
          );
        })}
        {/* Pad the last row so trailing cards don't stretch to fill the row */}
        {row.length < LETTERS_PER_ROW &&
          Array.from({ length: LETTERS_PER_ROW - row.length }).map((_, i) => (
            <View key={`spacer-${i}`} style={[styles.letterCard, styles.letterCardSpacer]} pointerEvents="none" />
          ))}
      </View>
    ),
    [isDark, isRTL, openLetter, userVocabulary, nativeCode],
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: { title: string; data: Letter[][] } }) => (
      <View style={[styles.sectionHeader, isDark && { backgroundColor: DARK_COLORS.background }]}>
        <Text style={[styles.sectionTitle, isDark && { color: DARK_COLORS.textSecondary }]}>{section.title}</Text>
        <Text style={[styles.sectionCount, isDark && { color: DARK_COLORS.textMuted }]}>{section.data.flat().length}</Text>
      </View>
    ),
    [isDark],
  );

  let content;
  if (loading) {
    content = (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={PRIMARY_COLOR} />
      </View>
    );
  } else if (error) {
    content = (
      <View style={styles.centered}>
        <Text style={[styles.errorText, isDark && { color: DARK_COLORS.text }]}>{error}</Text>
      </View>
    );
  } else if (!languageCode) {
    content = (
      <View style={styles.centered}>
        <Text style={[styles.errorText, isDark && { color: DARK_COLORS.text }]}>No learning language selected.</Text>
      </View>
    );
  } else {
    content = (
      <SectionList
        style={styles.container}
        sections={sections}
        keyExtractor={(row) => `row-${row[0]?.id}`}
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
        stickySectionHeadersEnabled
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <Text style={[styles.errorText, isDark && { color: DARK_COLORS.text }]}>No letters found for this language yet.</Text>
        }
      />
    );
  }

  return (
    <SafeAreaView edges={['bottom']} style={[styles.container, isDark && { backgroundColor: DARK_COLORS.background }]}>
      {content}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    padding: 12,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: 15,
    color: '#333',
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    backgroundColor: '#fff',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#6b7280',
    textTransform: 'uppercase',
  },
  sectionCount: {
    fontSize: 13,
    color: '#9ca3af',
  },
  row: {
    flexDirection: 'row',
  },
  rowRTL: {
    flexDirection: 'row-reverse',
  },
  letterCard: {
    flex: 1,
    margin: 6,
    aspectRatio: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 4,
    // Room for the progress bar along the bottom edge.
    paddingBottom: 10,
  },
  letterCardPressed: {
    opacity: 0.6,
    transform: [{ scale: 0.96 }],
  },
  progressTrack: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 8,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#e5e7eb',
    overflow: 'hidden',
  },
  letterCardSpacer: {
    borderColor: 'transparent',
    backgroundColor: 'transparent',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: PRIMARY_COLOR,
  },
  audioBadge: {
    position: 'absolute',
    top: 6,
    right: 7,
  },
  letterSign: {
    fontSize: 28,
    fontWeight: '700',
    color: '#111827',
  },
  letterName: {
    fontSize: 11,
    color: '#6b7280',
    marginTop: 2,
  },
});
