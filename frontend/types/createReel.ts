import type { Reel } from './dialogue';

export interface WizardVideoAsset {
  uri: string;
  durationMs: number;
  fileSizeBytes: number | null;
  mimeType: string | null;
  fileName: string | null;
}

export interface WizardImageAsset {
  uri: string;
  mimeType: string | null;
  fileName: string | null;
}

export interface DraftTranslation {
  localId: string;
  text: string;
  languageId: number | null;
}

// The dictionary word that one word of a line links to, or null if its link was
// removed. `position` counts the line's words from 1.
export interface DraftToken {
  position: number;
  word: { id: number; written_form: string } | null;
  // Changed in the editor, so it has to be saved
  isEdited: boolean;
  // Found in the dictionary by its spelling, not chosen by anyone. Saved apart
  // from the edited ones, so that a better link can replace it later.
  isSuggested?: boolean;
  // The word's full form, e.g. "برای من" for "برام". Empty if it was removed.
  expanded?: string | null;
}

export interface DraftSubtitleLine {
  localId: string;
  text: string;
  translations: DraftTranslation[];
  start_time_ms: number;
  end_time_ms: number;
  // The word links, and the text their positions are for: read them with
  // getLineTokens (utils/draftTokens), which follows later edits of `text`.
  tokens?: DraftToken[];
  tokensText?: string;
}

export interface CreateReelTranslationPayload {
  text: string;
  translation_language_id: number;
}

export interface CreateReelLinePayload {
  position: number;
  text: string;
  translations: CreateReelTranslationPayload[];
  start_time_ms: number;
  end_time_ms: number;
}

export interface CreateReelPayload {
  video: WizardVideoAsset;
  thumbnail: WizardImageAsset | null;
  title: string | null;
  languageId: number;
  lines: DraftSubtitleLine[];
}

export interface CreateReelResponse {
  message: string;
  // Same full shape GET /reels returns (language, created_by, stats,
  // user_interaction, dialogue.sentences with tokens/translations) - see
  // reels-service's ReelService.build_reel_response.
  reel: Reel;
}
