/**
 * Builds the Wiktionary page title for a dictionary word.
 *
 * Wiktionary titles entries by their plain spelling, without optional
 * pronunciation marks: داشتن has a page, داشتَن (with a fatha) doesn't. This
 * is deliberately not utils/wordNormalizer's normalizeWord, which is for
 * matching words: it uppercases (Wiktionary titles are case-sensitive) and
 * strips Greek accents (which Wiktionary keeps: the page is σπίτι, not σπιτι).
 *
 * fa: strip harakat, dagger alif and tatweel; Arabic kaf/ya -> Persian
 * el, en and others: trimmed only
 */
const TITLE_NORMALIZERS = {
  fa: (word) =>
    word
      .replace(/[ً-ٰٟ]/g, '') // harakat, dagger alif and other combining marks
      .replace(/ـ/g, '') // tatweel / kashida
      .replace(/ك/g, 'ک') // Arabic kaf -> Persian kaf
      .replace(/[يى]/g, 'ی'), // Arabic ya / alef maqsura -> Persian ya
};

export function wiktionaryTitle(word, learningLanguageCode) {
  const trimmed = (word ?? '').trim();
  const normalize = TITLE_NORMALIZERS[learningLanguageCode];
  return normalize ? normalize(trimmed) : trimmed;
}

/** The word's page on the Wiktionary written in `wikiLanguageCode`. */
export function wiktionaryUrl(word, learningLanguageCode, wikiLanguageCode = 'en') {
  const title = wiktionaryTitle(word, learningLanguageCode);
  return `https://${wikiLanguageCode}.wiktionary.org/wiki/${encodeURIComponent(title)}`;
}
