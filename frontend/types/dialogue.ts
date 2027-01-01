export interface Word {
  id: number;
  written_form: string;
  part_of_speech: string;
  level: string;
  article: string | null;
  audio_url: string;
  image_url: string | null;
}

// What the word popup shows: a dictionary word, or a word as it's written in the
// subtitles, with no id, if it has no link
export interface TappedWord {
  id: number | null;
  written_form: string;
  // See Token.expanded
  expanded: string | null;
}

// A word of a line as it's written, and what its popup shows: null for only
// punctuation, like "-", which has no popup
export interface SentenceWord {
  text: string;
  popup: TappedWord | null;
}

// The open word popup: the words of the line, and the one that's shown
export interface WordPopup {
  words: SentenceWord[];
  index: number;
  isRightToLeft: boolean;
}

export interface Token {
  id: number;
  position: number;
  part_of_speech: string;
  word: Word;
  // The word's full form - "مادر من" for "مادرم" - written by the creator or
  // found by backfill_tokens.py. Null if there is none, empty if the creator
  // removed it.
  expanded: string | null;
  // Matched by its spelling only - see utils/draftTokens' addSuggestions
  suggested?: boolean;
}

export interface SentenceTranslation {
  language_code: string;
  text: string;
}

export interface Sentence {
  id: number;
  position: number;
  start_time_ms: number;
  end_time_ms: number;
  text: string;
  normalized_text: string;
  // Raw from the API: every available translation, across all languages.
  translations: SentenceTranslation[];
  // Resolved client-side (ReelsContext.fetchReels) to the viewer's native
  // language, from `translations` - null if none exists for that language.
  translation: string | null;
  tokens: Token[];
  // Words whose link the creator removed
  unlinked_positions?: number[];
  // Their full forms, by position
  unlinked_expanded?: Record<string, string>;
}

export interface Dialogue {
  id: number;
  created_at: string;
  sentences: Sentence[];
}

export interface Language {
  id: number;
  code: string;
  name: string;
}

export interface UserInteraction {
  last_view_at: string;
  view_count: number;
  is_liked: boolean;
  is_saved: boolean;
  is_shared: boolean;
  comment: string | null;
}

export interface CreatedBy {
  id: number;
  username: string;
  profile_picture: string;
}

export interface Stats {
  views: number;
  likes: number;
  comments: number;
  saves: number;
}

export interface Reel {
  id: number;
  url: string;
  thumbnail_url: string;
  title: string | null;
  duration: number;
  created_at: string;
  // Nested {id, code, name} from reels-service's GET /reels and /reels/mine.
  // The Node-backed creator-profile reel list (GET /users/:id/reels) only
  // has the flat `language_id` column instead - see `language_id` below.
  language?: Language;
  // Present only on reels from the Node-backed creator-profile list, which
  // queries the `reels` table directly and never joins in the language row.
  language_id?: number;
  created_by: CreatedBy;
  stats: Stats;
  user_interaction: UserInteraction;
  // Absent/null for reels fetched without dialogue (e.g. the Node-backed
  // creator-profile reel list) - see ReelItem's lazy dialogue fetch.
  dialogue: Dialogue | null;
  // Recommendation engine stage 1 (ComprehensibilityFilter): percent of this
  // reel's unique words already in the viewer's vocabulary. Only present for
  // authenticated, personalized results.
  comprehensibility_percentage?: number | null;
  // Recommendation engine stage 2 (SpacedRepetitionPrioritizer): the single
  // FSRS due word this reel doubles as review for. Set on at most one reel
  // per personalized response - see ReelItem's review prompt overlay.
  review_word?: { id: number; written_form: string } | null;
}
