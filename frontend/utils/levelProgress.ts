import { PROFICIENCY_LEVELS } from '@/constants/Vocabulary';

// FSRS stability (days the memory is expected to last) from which a word
// counts as learned. Rating a word Good each time it's due gets there on the
// 5th review, about two weeks in; a single Easy isn't enough. Forgetting a
// word lowers its stability, so it can stop counting until it's relearned.
const LEARNED_STABILITY_DAYS = 21;

// The saved level (proficiency_level) is the one whose words are being learned:
// someone who picks B2 works on the B2 words. What the app shows is the level
// below, which is finished, on the way to it: "B1 ###--- B2".
//
// Two saved levels are special:
// - N (a beginner) works on the starter words and the A1 words together, and
//   goes on to A2. It's shown as N -> A1, the same as A1.
// - EX comes after C2 and isn't worked on: every C2 word is learned.
const levelIndex = (level?: string | null) => (PROFICIENCY_LEVELS as readonly string[]).indexOf(level ?? '');

/** The saved level after `level`, or null when there is none to move up to. */
export function getNextLevel(level: string): string | null {
  if (level === 'N') return 'A2';
  return PROFICIENCY_LEVELS[levelIndex(level) + 1] ?? null;
}

/** The level to show for a saved one: the last level the user has finished. */
export function getFinishedLevel(level?: string | null): string {
  return PROFICIENCY_LEVELS[Math.max(0, levelIndex(level) - 1)];
}

/** The level at the end of the bar for a saved one, or null after C2. */
export function getTargetLevel(level: string): string | null {
  if (level === 'EX') return null;
  return level === 'N' ? 'A1' : level;
}

/**
 * How much of a saved level's words the user has learned. Goes through the
 * whole dictionary, so call it when the result is needed, not on every review.
 */
export function getLevelProgress(
  words: { id: number | string; level?: string | null }[],
  userVocabulary: Record<string, { stability?: number | null }>,
  level: string,
): { percent: number; isComplete: boolean } {
  if (level === 'EX') return { percent: 100, isComplete: true };
  let total = 0;
  let learned = 0;
  for (const word of words) {
    if (word.level !== level && !(level === 'N' && word.level === 'A1')) continue;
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
 * The saved level the user has reached: `level` itself, or a higher one when every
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

/** The level-up of this language still to be celebrated, as saved levels, if there is one. */
export function getPendingLevelUp(language?: LevelLanguage | null): { from: string; to: string } | null {
  const from = levelIndex(language?.level_up_from);
  const to = levelIndex(language?.proficiency_level);
  // N to A1 isn't one: both are shown as N
  return from >= 0 && to > Math.max(from, 1) ? { from: PROFICIENCY_LEVELS[from], to: PROFICIENCY_LEVELS[to] } : null;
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
