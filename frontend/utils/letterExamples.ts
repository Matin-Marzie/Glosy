import { normalizeWord } from '@/utils/wordNormalizer';
import type { Letter } from '@/hooks/useLetters';

export type DictionaryWord = {
  id: number | string;
  written_form: string;
  part_of_speech?: string | null;
  level?: string | null;
  translations?: string[] | null;
};

// Easiest words first, so the examples are ones a learner can actually read.
const LEVEL_RANK: Record<string, number> = { A1: 0, A2: 1, AB: 2, B1: 3, B2: 4, C1: 5, C2: 6, EX: 7, N: 8 };

const FA_SHORT_VOWEL_PREFIX: Record<string, string> = {
  'اَ َ': 'اَ',
  'اِ ِ': 'اِ',
  'اُ ُ': 'اُ',
};
const FA_HAMZE = /[ءأؤئ]/;

/** Builds the test for "this word shows the letter" - by default, the word starts with it. */
const makeMatcher = (languageCode: string, letter: Letter): ((word: string) => boolean) => {
  const sign = letter.letter_sign;

  if (languageCode === 'fa') {
    // Short vowels are marks that the normalizer strips, so match the raw spelling.
    const shortPrefix = FA_SHORT_VOWEL_PREFIX[sign];
    if (shortPrefix) return (word) => word.trim().startsWith(shortPrefix);
    if (sign === 'ء') return (word) => FA_HAMZE.test(word);
    if (sign === 'ـّ') return (word) => word.includes('\u0651');
    const prefix = sign === 'آ ا' ? 'آ' : sign === 'او و' ? 'او' : sign === 'ای ی' ? 'ای' : sign;
    return (word) => normalizeWord(word, 'fa').startsWith(prefix);
  }

  // en/el: compare normalized (uppercased, accent-free) forms; 'σ ς' -> 'Σ'.
  const prefix = normalizeWord(sign.split(' ')[0], languageCode);
  return (word) => normalizeWord(word, languageCode).startsWith(prefix);
};

/** Up to `limit` dictionary words that show off the letter, easiest and translated ones first. */
export function findExampleWords(
  languageCode: string | undefined,
  letter: Letter | undefined,
  words: DictionaryWord[] | undefined,
  limit = 8
): DictionaryWord[] {
  if (!languageCode || !letter || !words?.length) return [];
  const matches = makeMatcher(languageCode, letter);

  const seen = new Set<string>();
  const found: DictionaryWord[] = [];
  for (const word of words) {
    if (!word?.written_form || word.part_of_speech === 'letter') continue;
    // Skip phrases - a single word reads better as an example.
    if (word.written_form.trim().includes(' ')) continue;
    if (!matches(word.written_form)) continue;
    const key = normalizeWord(word.written_form, languageCode);
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(word);
  }

  const hasTranslation = (w: DictionaryWord) => (w.translations?.length ? 0 : 1);
  const rank = (w: DictionaryWord) => LEVEL_RANK[w.level ?? ''] ?? 9;
  found.sort(
    (a, b) =>
      hasTranslation(a) - hasTranslation(b) ||
      rank(a) - rank(b) ||
      a.written_form.length - b.written_form.length
  );
  return found.slice(0, limit);
}
