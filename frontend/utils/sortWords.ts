import { PROFICIENCY_LEVELS } from '@/constants/Vocabulary';
import { isLearned, type FsrsVocabEntry } from '@/utils/fsrs';

export type SortDirection = 'asc' | 'desc';
export type SortField = 'level' | 'review' | 'alphabetical' | 'time';

/**
 * The chosen sorts, which work together: by level, then the day of the next
 * review, then alphabetically, then the time added. The order is fixed, from
 * the most words in common to the fewest, so that each one has an effect: the
 * other way around, there would be no equal words left for the next to sort.
 * Time is always on, the others are optional.
 */
export type WordSorts = { time: SortDirection } & Partial<Record<SortField, SortDirection>>;

export const DEFAULT_WORD_SORTS: WordSorts = { time: 'desc' };

export const isDefaultSorts = (sorts: WordSorts) =>
  sorts.time === DEFAULT_WORD_SORTS.time && !sorts.level && !sorts.review && !sorts.alphabetical;

// As shown in the filter sheet: time is first there, though it's applied last
export const WORD_SORT_OPTIONS: { field: SortField; label: string; directions: { value: SortDirection; label: string }[] }[] = [
  { field: 'time', label: 'Time added', directions: [{ value: 'desc', label: 'Newest' }, { value: 'asc', label: 'Oldest' }] },
  { field: 'level', label: 'Level', directions: [{ value: 'asc', label: 'Easiest' }, { value: 'desc', label: 'Hardest' }] },
  { field: 'review', label: 'Next review', directions: [{ value: 'asc', label: 'Soonest' }, { value: 'desc', label: 'Latest' }] },
  { field: 'alphabetical', label: 'Alphabetical', directions: [{ value: 'asc', label: 'A to Z' }, { value: 'desc', label: 'Z to A' }] },
];

type Word = { id: number | string; written_form?: string | null; level?: string | null };
type VocabularyEntry = FsrsVocabEntry & { created_at?: string | Date | null };

const DAY_MS = 24 * 60 * 60 * 1000;

const toTime = (date?: string | Date | null) => (date ? new Date(date).getTime() : NaN);

/**
 * Returns the words sorted by all the chosen sorts together. Words that have
 * nothing to sort by (not in the vocabulary, or learned for the next review)
 * come after the others, in both directions.
 * @param languageCode The words' language, for its alphabet's order
 */
export function sortWords<T extends Word>(
  words: T[],
  sorts: WordSorts,
  vocabulary: Record<string, VocabularyEntry>,
  languageCode?: string,
): T[] {
  const now = Date.now();
  // One collator for the whole sort: localeCompare would make one per call
  const collator = sorts.alphabetical ? new Intl.Collator(languageCode) : null;
  const alphabeticalSign = sorts.alphabetical === 'desc' ? -1 : 1;

  // getValue isn't called for a sort that's off: reading dates is slow
  const toKey = (getValue: () => number, direction?: SortDirection) => {
    if (!direction) return 0;
    const value = getValue();
    if (Number.isNaN(value)) return Number.MAX_VALUE;
    return direction === 'asc' ? value : -value;
  };

  const getLevel = (word: T) => {
    const index = (PROFICIENCY_LEVELS as readonly string[]).indexOf(word.level ?? '');
    return index < 0 ? NaN : index;
  };

  const getReview = (entry?: VocabularyEntry) => {
    const time = isLearned(entry) ? NaN : toTime(entry?.next_review_at);
    // The exact time, unless the words of a day are to be put in alphabetical
    // order. All due words are then together, as day 0.
    if (!collator || Number.isNaN(time)) return time;
    return time <= now ? 0 : Math.floor((time - now) / DAY_MS) + 1;
  };

  // The keys are worked out once per word, not on every comparison
  return words
    .map((word) => {
      const entry = vocabulary[word.id];
      return {
        word,
        level: toKey(() => getLevel(word), sorts.level),
        review: toKey(() => getReview(entry), sorts.review),
        time: toKey(() => toTime(entry?.created_at), sorts.time),
      };
    })
    .sort((a, b) =>
      a.level - b.level ||
      a.review - b.review ||
      (collator ? alphabeticalSign * collator.compare(a.word.written_form ?? '', b.word.written_form ?? '') : 0) ||
      a.time - b.time
    )
    .map(({ word }) => word);
}
