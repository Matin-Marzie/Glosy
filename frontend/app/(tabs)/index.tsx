import React, { useState, useEffect, useRef, useMemo, useCallback, startTransition } from 'react';
import { View, StyleSheet, Keyboard, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useAuth } from '@/context/AuthContext';
import { useVocabularyContext } from '@/context/VocabularyContext';
import { useSentenceContext } from '@/context/SentenceContext';
import { useDictionaryContext } from '@/context/DictionaryContext';
import { useProgress } from '@/context/ProgressContext';
import FilterBottomSheetModal, { DEFAULT_WORD_FILTERS, isDefaultFilters, type WordFilters } from '@/components/vocabulary/FilterBottomSheetModal';
import VocabularySearchField from '@/components/vocabulary/VocabularySearchField';
import VocabularyList from '@/components/vocabulary/VocabularyList';
import SentenceList from '@/components/sentences/SentenceList';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import { PROFICIENCY_LEVELS } from '@/constants/Vocabulary';
import { getDueWords, type FsrsVocabEntry } from '@/utils/fsrs';
import { sortWords } from '@/utils/sortWords';

// Strips Arabic tashkeel (harakat, U+0610–U+061A and U+064B–U+065F) so that
// bare-consonant queries match fully-vowelled text, and vice versa.
// Written as \u escapes, not literal glyphs - the two ranges are disjoint,
// and it's too easy to swap an endpoint by mistake with invisible bidi
// characters typed directly in the source (which is exactly what happened
// before: the old literal-glyph regex had the ranges' end points crossed,
// producing two wide overlapping ranges that swallowed ordinary Arabic/Farsi
// letters too, not just diacritics - e.g. "خانه" reduced to "").
function normalizeQuery(text: string): string {
  return text.trim().toLowerCase().replace(/[\u0610-\u061A\u064B-\u065F]/g, '');
}

export default function HomeScreen() {
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const { forceSync } = useAuth();
  const { userVocabulary } = useVocabularyContext();
  const { userSentences } = useSentenceContext();
  const { dictionary, dictionaryLoading } = useDictionaryContext();
  const { userProgress } = useProgress();
  const learningLanguageCode = (userProgress as any)?.languages?.find((lang: any) => lang.is_current_language)?.learning_language?.code;
  const [search, setSearch] = useState('');
  // Only the debounced search result lives in state - the list without a
  // search is derived during render, see sourceWords below
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  // Chosen in the filter sheet. The source is only for the list without a
  // search: a search always covers the whole dictionary.
  const [filters, setFilters] = useState<WordFilters>(DEFAULT_WORD_FILTERS);
  const { source, levels, sorts } = filters;
  const isEveryLevelShown = levels.length === PROFICIENCY_LEVELS.length;
  // True only while a non-empty search query is debouncing/being computed -
  // the empty-query "my words" path is immediate, so it never sets this.
  const [isSearching, setIsSearching] = useState(false);
  // 'words' shows the vocabulary list (search/filter included); 'sentences'
  // shows sentences saved from reel subtitles.
  const [activeTab, setActiveTab] = useState('words');
  const debounceTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Bumped on pull-to-refresh so VocabularyListItem recomputes its "next
  // review in X" countdown against the current time - that display is
  // otherwise only recalculated when next_review_at itself changes (i.e.
  // after an actual review), so it goes stale the longer the list sits open.
  const [refreshedAt, setRefreshedAt] = useState(() => Date.now());
  const [isRefreshing, setIsRefreshing] = useState(false);
  // Pushes any pending local vocabulary changes to the backend (POST
  // /user/sync) before refreshing, so e.g. FSRS review state recorded
  // offline is flushed and next_review_at countdowns reflect the latest
  // synced state, not just stale local data.
  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await forceSync();
    setRefreshedAt(Date.now());
    setIsRefreshing(false);
  }, [forceSync]);

  // Sort by created_at descending without re-allocating Date objects inside
  // the comparator (decorate-sort-undecorate) - a plain `new Date(...)`
  // comparator allocates twice per comparison, which adds up fast at
  // dictionary scale and was blocking the JS thread long enough to trip
  // VirtualizedList's "slow to update" warning.
  const sortByCreatedAtDesc = useCallback((items, getCreatedAt) => {
    return items
      .map((item) => ({ item, ts: new Date(getCreatedAt(item) || 0).getTime() }))
      .sort((a, b) => b.ts - a.ts)
      .map(({ item }) => item);
  }, []);

  const sortedSentences = useMemo(() => {
    const items = Object.entries(userSentences || {}).map(([id, entry]) => ({ id: Number(id), entry }));
    return sortByCreatedAtDesc(items, (sentenceItem) => sentenceItem.entry?.created_at);
  }, [userSentences, sortByCreatedAtDesc]);

  // Ref for filter bottom sheet modal
  const vocabularyFilterRef = useRef<BottomSheetModal>(null);

  // Callbacks
  const handleFilterOpen = useCallback(() => {
    Keyboard.dismiss();
    vocabularyFilterRef.current?.present();
  }, []);

  const handleFilterSheetChange = useCallback((index: number) => {
    setIsFilterModalOpen(index >= 0);
  }, []);

  // A transition, so that taps in the sheet can interrupt drawing the new list
  const handleFiltersApply = useCallback((newFilters: WordFilters) => {
    startTransition(() => setFilters(newFilters));
  }, []);

  const words = useMemo(() => dictionary?.words || [], [dictionary]);

  // id -> word lookup, built once per dictionary fetch (not per vocabulary
  // change) so deriving "my saved words" never has to scan the full
  // dictionary - only Object.keys(userVocabulary), which is normally far
  // smaller than the dictionary itself.
  // Keys are normalized to strings: words.id is a Postgres bigint, which
  // node-postgres returns as a string (no numeric precision loss) - so
  // word.id is already a string here. Map, unlike plain object access or
  // the `in` operator, does NOT coerce number/string keys as equal, so both
  // sides must be strings or a lookup with the "wrong" type silently misses.
  const wordsById = useMemo(() => {
    const map = new Map();
    for (const word of words) map.set(String(word.id), word);
    return map;
  }, [words]);

  // Words the review screen would show now, for the count on its button.
  // Like the countdowns in the list, brought up to date by pull-to-refresh.
  const dueCount = useMemo(
    () => getDueWords((userVocabulary ?? {}) as Record<string, FsrsVocabEntry>).filter((w) => wordsById.has(w.wordId)).length,
    [userVocabulary, wordsById, refreshedAt],
  );

  // Each word's normalized written_form, computed once per dictionary instead
  // of on every keystroke. Search used to call normalizeQuery() (trim +
  // lowercase + diacritics-strip) on all ~11,000 words every single time the
  // debounce fired - the word's own text never changes, only the query does.
  // Built lazily on the first search, not on every dictionary change - most
  // dictionary loads (app start, language switch) never lead to a search,
  // and this is the most expensive index on the screen.
  const searchIndexRef = useRef<{ words: any[]; entries: { word: any; normalized: string; normalizedTranslations: string[] }[] } | null>(null);
  const getSearchIndex = useCallback(() => {
    let index = searchIndexRef.current;
    if (!index || index.words !== words) {
      index = {
        words,
        entries: words.map((word) => ({
          word,
          normalized: normalizeQuery(word.written_form ?? ''),
          normalizedTranslations: (word.translations ?? []).map((t) => normalizeQuery(t ?? '')),
        })),
      };
      searchIndexRef.current = index;
    }
    return index.entries;
  }, [words]);

  const query = normalizeQuery(search);
  const isQueryEmpty = !query;

  // The words shown when search is empty. Derived during render instead of
  // copied into state by an effect, so a vocabulary/dictionary change costs
  // one render and one pass, not two. Skipped while searching.
  const sourceWords = useMemo(() => {
    if (!isQueryEmpty) return [];
    if (source === 'all') return words;
    if (source === 'new') {
      const vocabulary = (userVocabulary ?? {}) as Record<string, unknown>;
      return words.filter((word: any) => !vocabulary[word.id]);
    }
    if (!userVocabulary) return [];
    return Object.keys(userVocabulary)
      .map((id) => wordsById.get(id))
      .filter(Boolean);
  }, [isQueryEmpty, source, userVocabulary, words, wordsById]);

  // Debounced search effect
  useEffect(() => {
    if (debounceTimeout.current) clearTimeout(debounceTimeout.current);

    if (!query) {
      setIsSearching(false);
      return;
    }

    // Show the spinner immediately (covers both the debounce wait and the
    // search itself), not just while the setTimeout callback runs.
    setIsSearching(true);

    debounceTimeout.current = setTimeout(() => {
      // Filter by search query using each word's precomputed normalized
      // form (see getSearchIndex) - only a cheap startsWith()/includes()
      // per word now, not a fresh normalize+compare on every keystroke.
      // Matches either the word's own spelling (prefix) or any of its
      // translations (substring) - so searching in your native language
      // finds the target-language word too.
      const filtered = getSearchIndex()
        .filter((entry) =>
          entry.normalized.startsWith(query) ||
          entry.normalizedTranslations.some((t) => t.includes(query))
        )
        .map((entry) => entry.word);

      setSearchResults(filtered);
      setIsSearching(false);
    }, 500);

    return () => clearTimeout(debounceTimeout.current ?? undefined);
  }, [query, getSearchIndex]);

  // The words or search results, with the filter sheet's levels and order
  const shownWords = isQueryEmpty ? sourceWords : searchResults;
  const filteredWords = useMemo(() => {
    const atLevels = isEveryLevelShown ? shownWords : shownWords.filter((word: any) => levels.includes(word.level));
    return sortWords(atLevels, sorts, (userVocabulary ?? {}) as Record<string, FsrsVocabEntry>, learningLanguageCode);
  }, [shownWords, levels, isEveryLevelShown, sorts, userVocabulary, learningLanguageCode]);

  return (
    <View style={[styles.container, isDark && { backgroundColor: DARK_COLORS.background }]}>
      <View style={[styles.tabBar, isDark && { borderBottomColor: DARK_COLORS.border }]}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'words' && styles.tabButtonActive]}
          onPress={() => setActiveTab('words')}
        >
          <Text style={[styles.tabButtonText, isDark && { color: DARK_COLORS.textSecondary }, activeTab === 'words' && styles.tabButtonTextActive]}>
            Words
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'sentences' && styles.tabButtonActive]}
          onPress={() => setActiveTab('sentences')}
        >
          <Text style={[styles.tabButtonText, isDark && { color: DARK_COLORS.textSecondary }, activeTab === 'sentences' && styles.tabButtonTextActive]}>
            Sentences
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.navIconButton, styles.reviewButton]}
          onPress={() => router.push('/cardReview')}
          hitSlop={{ top: 12, bottom: 12 }}
          accessibilityRole="button"
          accessibilityLabel={`Review words, ${dueCount} due`}
        >
          <FontAwesome name="clone" size={18} color={dueCount > 0 ? PRIMARY_COLOR : isDark ? DARK_COLORS.textSecondary : '#9ca3af'} />
          {dueCount > 0 && <Text style={styles.reviewCount}>{dueCount > 99 ? '99+' : dueCount}</Text>}
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.navIconButton}
          onPress={() => router.push('/letters')}
          hitSlop={12}
        >
          <FontAwesome name="font" size={18} color={isDark ? DARK_COLORS.textSecondary : '#9ca3af'} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.navIconButton}
          onPress={() => router.push('/videos')}
          hitSlop={12}
        >
          <FontAwesome name="youtube-play" size={18} color={isDark ? DARK_COLORS.textSecondary : '#9ca3af'} />
        </TouchableOpacity>
      </View>

      {activeTab === 'words' ? (
        <>
          <VocabularySearchField
            search={search}
            onSearchChange={setSearch}
            onFilterPress={handleFilterOpen}
            editable={!isFilterModalOpen}
            isFilterActive={!isDefaultFilters(filters)}
          />

          {/* Only block on the first load - a background refresh of a stale
              cached dictionary keeps showing the list it already has */}
          {dictionaryLoading && words.length === 0 ? (
            <View style={styles.searchingContainer}>
              <ActivityIndicator size="large" color={PRIMARY_COLOR} />
              <Text style={[styles.loadingText, isDark && { color: DARK_COLORS.textSecondary }]}>
                Loading dictionary...
              </Text>
            </View>
          ) : isSearching ? (
            <View style={styles.searchingContainer}>
              <ActivityIndicator size="large" color={PRIMARY_COLOR} />
            </View>
          ) : (
            <VocabularyList
              // Back to the top when a choice in the filter sheet changes
              key={JSON.stringify(filters)}
              words={filteredWords}
              refreshedAt={refreshedAt}
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              emptyText={isEveryLevelShown ? undefined : levels.length > 0 ? 'No words at the selected levels' : 'No levels selected'}
            />
          )}

          {/* Filter Bottom Sheet Modal */}
          <FilterBottomSheetModal
            ref={vocabularyFilterRef}
            appliedFilters={filters}
            onApply={handleFiltersApply}
            onSheetChange={handleFilterSheetChange}
          />
        </>
      ) : (
        <SentenceList sentences={sortedSentences} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
  },
  tabButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabButtonActive: {
    borderBottomColor: PRIMARY_COLOR,
  },
  tabButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9ca3af',
  },
  tabButtonTextActive: {
    color: PRIMARY_COLOR,
  },
  navIconButton: {
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reviewButton: {
    flexDirection: 'row',
    gap: 6,
  },
  reviewCount: {
    fontSize: 13,
    fontWeight: '700',
    color: PRIMARY_COLOR,
  },
  searchingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#9ca3af',
  },
});
