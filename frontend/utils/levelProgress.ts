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
    const entry = userVocabulary[word.id];
    if (entry && (entry.stability ?? 0) >= LEARNED_STABILITY_DAYS) learned++;
  }
  return {
    // Rounded down, so 100% only shows when every word is learned
    percent: total > 0 ? Math.floor((learned / total) * 100) : 0,
    isComplete: total > 0 && learned === total,
  };
}

/**
 * The level the user has reached: `level` itself, or a higher one when every
 * word of it is learned. Can be several levels up, if the next ones are
 * already learned too.
 */
export function getReachedLevel(
  words: Parameters<typeof getLevelProgress>[0],
  userVocabulary: Parameters<typeof getLevelProgress>[1],
  level: string,
): string {
  let reached = level;
  let next = getNextLevel(reached);
  while (next && getLevelProgress(words, userVocabulary, reached).isComplete) {
    reached = next;
    next = getNextLevel(reached);
  }
  return reached;
}

const levelIndex = (level?: string | null) => (PROFICIENCY_LEVELS as readonly string[]).indexOf(level ?? '');

export interface LevelLanguage {
  id: number | string | null;
  proficiency_level?: string;
  // The level before a level-up the user hasn't been shown yet. Only on the
  // phone, saved with the level itself, so closing the app before or during
  // the celebration doesn't lose it.
  level_up_from?: string;
  is_current_language?: boolean;
  // How much of the level is learned, 0-100. Updated for the current language
  // when the language sheet opens, and saved on the server: the other
  // languages' words aren't on the phone.
  level_percent?: number;
  experience?: number;
  learning_language?: { code?: string; name?: string };
}

/** The level-up of this language still to be celebrated, if there is one. */
export function getPendingLevelUp(language?: LevelLanguage | null): { from: string; to: string } | null {
  const from = levelIndex(language?.level_up_from);
  const to = levelIndex(language?.proficiency_level);
  return from >= 0 && to > from ? { from: PROFICIENCY_LEVELS[from], to: PROFICIENCY_LEVELS[to] } : null;
}

/**
 * The server's languages, keeping this phone's level and XP where they aren't
 * lower: XP earned since the last sync isn't on the server yet. A
 * level-up the server doesn't know yet would otherwise be undone by any
 * answer that was already on its way, and then celebrated a second time.
 */
export function keepHigherLevels<T extends LevelLanguage>(local: T[] | undefined, fromServer: T[]): T[] {
  return fromServer.map((language) => {
    const mine = local?.find((l) => l.id != null && Number(l.id) === Number(language.id));
    if (!mine) return language;
    const experience = Math.max(mine.experience ?? 0, language.experience ?? 0);
    if (levelIndex(mine.proficiency_level) < levelIndex(language.proficiency_level)) return { ...language, experience };
    return {
      ...language,
      experience,
      proficiency_level: mine.proficiency_level,
      level_up_from: mine.level_up_from,
      // The server's percentage is about the lower level
      ...(mine.proficiency_level !== language.proficiency_level && { level_percent: mine.level_percent }),
    };
  });
}
