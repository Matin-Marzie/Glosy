import { FLASHCARD_BATCH_SIZE } from './App';

/**
 * Default values for user state
 */

export const DEFAULT_USER_PROFILE = {
  id: null,
  first_name: 'Guest',
  last_name: null,
  username: 'guest_user',
  email: 'guest@example.com',
  profile_picture: null,
  bio: null,
  link: null,
  joined_date: null,
  age: null,
  preferences: '',
  notifications: true,
};

export const DEFAULT_USER_PROGRESS = {
  energy: 100,
  coins: 20,
  languages: [
    {
      id: null,
      is_current_language: true,
      native_language: {
        id: 1,
        name: 'English',
        code: 'en',
      },
      learning_language: {
        id: 2,
        name: 'Greek',
        code: 'el',
      },
      created_at: null,
      proficiency_level: 'N',
      experience: 0
    },
  ],
};

export const DEFAULT_USER_VOCABULARY = {};

export const DEFAULT_USER_SENTENCES = {};

export const DEFAULT_USER_REELS = [];

export const DEFAULT_VIBRATION_SETTINGS = {
  enabled: true,
  buttons: true,
  animations: true,
  wordOfWonders: true,
  wordle: true,
};

export const DEFAULT_SOUND_SETTINGS = {
  enabled: true,
};

// Default reminder time is 8:00 PM, matching what onboarding schedules on first grant
export const DEFAULT_REMINDER_SETTINGS = {
  enabled: false,
  hour: 20,
  minute: 0,
};

// On by default: a streak is easy to lose by forgetting, and this only goes
// off on a day the streak is at risk. Needs notification permission.
export const DEFAULT_STREAK_REMINDER_SETTINGS = {
  enabled: true,
};

// AsyncStorage keys
export const STORAGE_KEYS = {
  USER_PROFILE: 'user_profile',
  USER_PROGRESS: 'user_progress',
  USER_VOCABULARY: 'user_vocabulary',
  USER_VOCABULARY_CHANGES: 'user_vocabulary_changes',
  // The language (its user_languages id) and day the vocabulary was last read
  // from the server, as 'id:YYYY-MM-DD'; see useVocabularyRefresh
  VOCABULARY_FETCHED_ON: 'vocabulary_fetched_on',
  // Translations known from the user's other languages; see KnownTranslationsContext
  KNOWN_TRANSLATIONS: 'known_translations',
  USER_SENTENCES: 'user_sentences',
  USER_SENTENCE_CHANGES: 'user_sentence_changes',
  USER_REELS: 'user_reels',
  ONBOARDING_COMPLETE: 'onboarding_complete',
  VIBRATION_SETTINGS: 'vibration_settings',
  SOUND_SETTINGS: 'sound_settings',
  REMINDER_SETTINGS: 'reminder_settings',
  // Finished games not yet synced, as a change-set ({ inserts: { [id]: session } })
  GAME_SESSIONS: 'game_sessions',
  // The streak the server last returned ({ length, last_day, longest })
  STREAK: 'streak',
  STREAK_REMINDER_SETTINGS: 'streak_reminder_settings',
  // The last day of the lost streak the "streak ended" message was shown for
  STREAK_LOST_SEEN: 'streak_lost_seen',
  // The first day of the streak the "lost by being offline" message was shown for
  STREAK_CUT_SEEN: 'streak_cut_seen',
  // The current year's activity (games per day) for the heatmap, kept here so
  // opening it needs no request; see StreakContext
  ACTIVITY_YEAR: 'activity_year',
  // The day the streak was last read from the server (it's read once a day)
  STREAK_FETCHED_ON: 'streak_fetched_on',
  // The different words reviewed today, in any language, until there are
  // enough to extend the streak ({ date, wordIds })
  REVIEWED_TODAY: 'reviewed_today',
  // Cards already rated in an unfinished flashcard batch, and the language
  // they're in ({ language, done }), so closing the review, or running out of
  // due words, keeps the count
  FLASHCARD_BATCH: 'flashcard_batch',
  // The unfinished Word of Wonders level of each language, to continue it
  // ({ [language]: saved level }, see WordOfWonders/savedGame.js)
  WORD_OF_WONDERS: 'word_of_wonders',
  // The last finished Wordle games, oldest first; true = won (see Wordle/reward.js)
  WORDLE_RESULTS: 'wordle_results',
};

// Validators for loaded data
export const validators = {
  userProfile: (data) =>
    data && typeof data === 'object' && data.username,

  userProgress: (data) =>
    data && typeof data === 'object' &&
    data.energy !== undefined &&
    data.coins !== undefined,

  userVocabulary: (data) =>
    data && typeof data === 'object',

  knownTranslations: (data) =>
    data && typeof data === 'object' &&
    typeof data.languagesKey === 'string' &&
    typeof data.fetchedOn === 'string' &&
    data.translations && typeof data.translations === 'object',

  userReels: (data) =>
    Array.isArray(data),

  vocabularyChanges: (data) =>
    data && typeof data === 'object' &&
    typeof data.inserts === 'object' &&
    typeof data.updates === 'object' &&
    typeof data.deletes === 'object',

  userSentences: (data) =>
    data && typeof data === 'object',

  sentenceChanges: (data) =>
    data && typeof data === 'object' &&
    typeof data.inserts === 'object' &&
    typeof data.updates === 'object' &&
    typeof data.deletes === 'object',

  gameSessions: (data) =>
    data && typeof data === 'object' &&
    typeof data.inserts === 'object' &&
    typeof data.updates === 'object' &&
    typeof data.deletes === 'object',

  streak: (data) =>
    data && typeof data === 'object' &&
    Number.isInteger(data.length) &&
    Number.isInteger(data.longest) &&
    (data.last_day === null || typeof data.last_day === 'string'),

  onboardingComplete: (data) =>
    typeof data === 'boolean',

  vibrationSettings: (data) =>
    data && typeof data === 'object' &&
    typeof data.enabled === 'boolean' &&
    typeof data.buttons === 'boolean' &&
    typeof data.animations === 'boolean' &&
    typeof data.wordOfWonders === 'boolean' &&
    typeof data.wordle === 'boolean',

  soundSettings: (data) =>
    data && typeof data === 'object' && typeof data.enabled === 'boolean',

  wordleResults: (data) => Array.isArray(data) && data.every((won) => typeof won === 'boolean'),

  streakLostSeen: (data) => data === null || typeof data === 'string',

  activityYear: (data) =>
    data === null || (
      typeof data === 'object' &&
      typeof data.owner === 'string' &&
      Number.isInteger(data.year) &&
      typeof data.fetchedOn === 'string' &&
      typeof data.days === 'object' && data.days !== null &&
      Object.values(data.days).every((count) => Number.isInteger(count))
    ),

  reviewedToday: (data) =>
    data && typeof data === 'object' &&
    typeof data.date === 'string' &&
    Array.isArray(data.wordIds),

  flashcardBatch: (data) =>
    data && typeof data === 'object' &&
    typeof data.language === 'string' &&
    Number.isInteger(data.done) && data.done >= 0 && data.done < FLASHCARD_BATCH_SIZE,

  wordOfWonders: (data) =>
    data && typeof data === 'object' && !Array.isArray(data),

  streakReminderSettings: (data) =>
    data && typeof data === 'object' && typeof data.enabled === 'boolean',

  reminderSettings: (data) =>
    data && typeof data === 'object' &&
    typeof data.enabled === 'boolean' &&
    Number.isInteger(data.hour) && data.hour >= 0 && data.hour <= 23 &&
    Number.isInteger(data.minute) && data.minute >= 0 && data.minute <= 59,
};
