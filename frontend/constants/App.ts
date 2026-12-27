export const APP_NAME = 'glosy';
export const APP_TAGLINE = 'Personalized Language Learning';
export const PRIMARY_COLOR = '#0f8690';

// Coins, and also XP, for each card rated in the flashcards (app/cardReview.tsx):
// +10 of both for a full batch
export const FLASHCARD_BATCH_SIZE = 10;
export const FLASHCARD_CARD_REWARD = 1;

// Different words to review in a day for it to count for the streak
export const STREAK_REVIEW_WORDS = 10;

// Coins for each proficiency level reached (LevelUpCelebration)
export const LEVEL_UP_COIN_REWARD = 1000;

// Coins for watching an ad to the end (CoinsSheet)
export const AD_COIN_REWARD = 20;

// Max times a user can change their current learning language (switch or add)
// per window - each change can fetch a whole dictionary, so this keeps the
// client under the backend's dictionaryLimiter (20 requests / 15 min per IP).
// Same number as the backend, so there's no spare room for other dictionary
// fetches (onboarding, retries) in the same window.
export const changeLearningLanguageLimit = 20;
export const CHANGE_LEARNING_LANGUAGE_WINDOW_MS = 15 * 60 * 1000;

export const DARK_COLORS = {
  background: '#121212',
  surface: '#1c1c1c',
  border: '#333',
  text: '#fff',
  textSecondary: '#aaa',
  textMuted: '#888',
} as const;
