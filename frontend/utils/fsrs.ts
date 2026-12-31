/**
 * FSRS (Free Spaced Repetition Scheduler) for graded word reviews.
 *
 * Unlike spacedRepetition.ts (a fixed-interval curve for passive,
 * no-feedback encounters, e.g. a word passing by in a reel), this is the
 * per-card adaptive scheduler for reviews that carry an actual recall
 * outcome - future exercise screens (multiple choice, free-form
 * translation, tile sorting, pair matching) each map their own result down
 * to a Rating and call scheduleReview() with it.
 *
 * Runs entirely on-device (no network/backend dependency), using ts-fsrs's
 * bundled default weights - no per-user training data is needed to start.
 *
 * Short-term (Learning/Relearning) sub-day steps are enabled: a missed word
 * can resurface within the same session (e.g. wrong in one game round,
 * asked again a few minutes later) instead of always waiting a full day.
 * ts-fsrs tracks a card's position in that step ladder in `learning_steps`,
 * which is persisted alongside stability/difficulty/lapses/state so it
 * survives app restarts instead of silently resetting to step 0.
 *
 * learning_steps adds a '4h' rung after ts-fsrs's default ['1m','10m'], so a
 * new card gets one more same-day reinforcement (10m -> 4h -> graduates to
 * Review) instead of jumping straight from 10 minutes to a multi-day
 * interval. Verified empirically (not just from the type docs) that this
 * only affects the short-term ladder - the long-term progression once a
 * card is in Review state (which grows from stability/difficulty) is
 * unchanged.
 */
import { fsrs, generatorParameters, createEmptyCard, Rating, State, type Card } from 'ts-fsrs';

export { Rating, State };

const scheduler = fsrs(generatorParameters({ enable_short_term: true, learning_steps: ['1m', '10m', '4h'] }));

export interface FsrsVocabEntry {
  stability?: number | null;
  difficulty?: number | null;
  lapses?: number | null;
  fsrs_state?: number | null;
  learning_steps?: number | null;
  review_count?: number | null;
  last_review?: string | Date | null;
  next_review_at?: string | Date | null;
}

export interface FsrsReviewResult {
  stability: number;
  difficulty: number;
  lapses: number;
  fsrs_state: number;
  learning_steps: number;
  review_count: number;
  last_review: string;
  next_review_at: string;
}

function entryToCard(entry: FsrsVocabEntry | undefined, now: Date): Card {
  // No prior FSRS state (brand-new word, or seeded before this field existed) -
  // treat as a fresh card; ts-fsrs handles the first-review formulas itself.
  if (!entry || entry.stability == null || entry.fsrs_state == null) {
    return createEmptyCard(now);
  }
  return {
    due: new Date(entry.next_review_at ?? now),
    stability: entry.stability,
    difficulty: entry.difficulty ?? 0,
    elapsed_days: 0,
    scheduled_days: 0,
    learning_steps: entry.learning_steps ?? 0,
    reps: entry.review_count ?? 0,
    lapses: entry.lapses ?? 0,
    state: entry.fsrs_state as State,
    last_review: entry.last_review ? new Date(entry.last_review) : undefined,
  };
}

/**
 * Computes the next FSRS scheduling state for a word after a graded review.
 * Call this from a review/exercise screen, then dispatch
 * VOCABULARY_ACTIONS.UPDATE with the returned fields merged into the payload
 * (see VocabularyContext.reviewWord, which does exactly that).
 */
export function scheduleReview(
  entry: FsrsVocabEntry | undefined,
  rating: Exclude<Rating, Rating.Manual>,
  now: Date = new Date(),
): FsrsReviewResult {
  const card = entryToCard(entry, now);
  // A last review after `now` can't be real: it was made while the phone's
  // clock was set ahead (then put back), or synced from a phone with a wrong
  // clock. ts-fsrs refuses it (FSRSValidationError: Invalid delta_t "-6") and
  // the review would crash, so treat it as having happened now.
  if (card.last_review && card.last_review.getTime() > now.getTime()) {
    card.last_review = now;
  }
  const { card: updated } = scheduler.next(card, now, rating);
  return {
    stability: updated.stability,
    difficulty: updated.difficulty,
    lapses: updated.lapses,
    fsrs_state: updated.state,
    learning_steps: updated.learning_steps,
    review_count: updated.reps,
    last_review: now.toISOString(),
    next_review_at: updated.due.toISOString(),
  };
}

// FSRS stability (days the memory is expected to last) from which a word is
// learned for good and never comes up for review again: a C1 speaker doesn't
// forget "house". Higher than what counts towards finishing a level
// (LEARNED_STABILITY_DAYS in levelProgress.ts), which still needs reviews.
export const NO_REVIEW_STABILITY_DAYS = 180;

/**
 * Whether a word is learned for good. Read from its stability, so it needs no
 * field of its own and is the same on every device. Forgetting the word lowers
 * its stability, and so does "Forgot" in the word list, a review rated Again.
 */
export function isLearned(entry: FsrsVocabEntry | null | undefined): boolean {
  return entry?.fsrs_state === State.Review && (entry.stability ?? 0) >= NO_REVIEW_STABILITY_DAYS;
}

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

/** When a rating given now would bring the word back, e.g. "3d", or "Learned" */
export function ratingInterval(
  entry: FsrsVocabEntry | undefined,
  rating: Exclude<Rating, Rating.Manual>,
  now: Date = new Date(),
): string {
  const result = scheduleReview(entry, rating, now);
  return isLearned(result) ? 'Learned' : formatInterval(new Date(result.next_review_at).getTime() - now.getTime());
}

// Stability given to a word the user marks as learned, the same as words
// seeded as learned (see seedFieldsForDistance)
const LEARNED_SEED_STABILITY_DAYS = 365;

/**
 * FSRS state of a word the user marks as learned (see isLearned). Not a
 * review, so its review count, lapses and difficulty stay as they are.
 */
export function learnedFields(entry: FsrsVocabEntry | null | undefined, now: Date = new Date()) {
  return {
    stability: LEARNED_SEED_STABILITY_DAYS,
    difficulty: entry?.difficulty || 5.0,
    fsrs_state: State.Review,
    learning_steps: 0,
    last_review: now.toISOString(),
    next_review_at: new Date(now.getTime() + LEARNED_SEED_STABILITY_DAYS * 86_400_000).toISOString(),
  };
}

/** Whether a word should be reviewed now. A learned word never is. */
export function isDue(entry: FsrsVocabEntry | null | undefined, now: Date = new Date()): boolean {
  return !!entry?.next_review_at && new Date(entry.next_review_at) <= now && !isLearned(entry);
}

/**
 * FSRS state for words seeded as "already known" (onboarding auto-fill),
 * based on how many proficiency levels below the user's stated level the
 * word's own level is (distance 0 = the target level itself).
 * Mirrors the backend's auto-seed exactly (userVocabularyModel.js
 * addByProficiencyLevel) - seeded words go straight into Review state
 * instead of New:
 *   distance 0  -> first review in 1 to 60 days
 *   distance 1  -> first review in 60 to 120 days
 *   distance 2  -> first review in 120 to 180 days
 *   distance 3+ -> learned (see isLearned), never reviewed
 * vocabularyReducer's ADD_MANY picks a random stability per word from the
 * range, so a whole bucket of words doesn't all get the exact same
 * next_review_at (see its comment for why).
 */
export function seedFieldsForDistance(distance: number) {
  const [minStability, maxStability] = [[1, 60], [60, 120], [120, 180]][distance]
    ?? [LEARNED_SEED_STABILITY_DAYS, LEARNED_SEED_STABILITY_DAYS];
  return { minStability, maxStability, difficulty: 5.0, fsrsState: State.Review };
}

/**
 * Words currently due for review (see isDue), most-overdue first. Used by
 * review/exercise screens (and games like Wordle) to pick what to practice
 * next.
 */
export function getDueWords<T extends FsrsVocabEntry>(
  userVocabulary: Record<string, T>,
  now: Date = new Date(),
): Array<{ wordId: string } & T> {
  return Object.entries(userVocabulary)
    .filter(([, e]) => isDue(e, now))
    .map(([wordId, e]) => ({ wordId, ...e }))
    .sort((a, b) => new Date(a.next_review_at!).getTime() - new Date(b.next_review_at!).getTime());
}

// Stability (days) at which a word counts as fully mastered, ~3 months.
const MASTERED_STABILITY_DAYS = 90;
// Shown for a word that's in the vocabulary but has no FSRS state yet.
const STARTED_PROGRESS = 0.05;

/**
 * How well a word is known right now, 0..1:
 *   retrievability (chance of recalling it now - drops while a review is due)
 *   x stability on a log scale (how long the memory lasts; full at ~90 days).
 * Both must be high for a full bar: a word just learned has high recall but
 * little stability, and a stable word left long overdue loses recall.
 * 0 when the word isn't in the vocabulary at all. `masteredDays` lets a
 * screen make a full bar easier to reach (e.g. letters).
 */
export function wordProgress(
  entry: FsrsVocabEntry | undefined,
  now: Date = new Date(),
  masteredDays: number = MASTERED_STABILITY_DAYS,
): number {
  if (!entry) return 0;
  if (entry.stability == null || entry.fsrs_state == null) return STARTED_PROGRESS;
  // Never reviewed again, so its recall would only sink over the years
  if (isLearned(entry)) return 1;
  const recall = scheduler.get_retrievability(entryToCard(entry, now), now, false);
  const strength = Math.min(1, Math.log1p(entry.stability) / Math.log1p(masteredDays));
  return Math.max(STARTED_PROGRESS, recall * strength);
}
