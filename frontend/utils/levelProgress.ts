import { PROFICIENCY_LEVELS } from '@/constants/Vocabulary';

// FSRS stability (days the memory is expected to last) from which a word
// counts as learned. Rating a word Good each time it's due gets there on the
// 5th review, about two weeks in; a single Easy isn't enough. Forgetting a
// word lowers its stability, so it can stop counting until it's relearned.
const LEARNED_STABILITY_DAYS = 21;

// The last level reached by learning words. 'EX' (place names, specialist
// terms) comes after it, but isn't a level users can pick or move up to.
const LAST_LEVEL = 'C2';

/** The level right after `level`, or null when there is none to move up to. */
export function getNextLevel(level: string): string | null {
  const index = (PROFICIENCY_LEVELS as readonly string[]).indexOf(level);
  if (index < 0 || index >= PROFICIENCY_LEVELS.indexOf(LAST_LEVEL)) return null;
  return PROFICIENCY_LEVELS[index + 1];
}

/**
 * How much of one level's words the user has learned. Goes through the whole
 * dictionary, so call it when the result is needed, not on every review.
 */
export function getLevelProgress(
  words: { id: number | string; level?: string | null }[],
  userVocabulary: Record<string, { stability?: number | null }>,
  level: string,
): { percent: number; isComplete: boolean } {
  let total = 0;
  let learned = 0;
  for (const word of words) {
    if (word.level !== level) continue;
    total++;
    if ((userVocabulary[word.id]?.stability ?? 0) >= LEARNED_STABILITY_DAYS) learned++;
  }
  return {
    // Rounded down, so 100% only shows when every word is learned
    percent: total > 0 ? Math.floor((learned / total) * 100) : 0,
    isComplete: total > 0 && learned === total,
  };
}
