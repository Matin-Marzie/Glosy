import type { DraftSubtitleLine, DraftToken } from '@/types/createReel';

/** A word of the dictionary, as the API sends it. */
export interface DictionaryWord {
  // A string: node-postgres returns bigint columns that way
  id: string | number;
  written_form: string;
  part_of_speech: string | null;
  level: string | null;
  translations?: string[] | null;
}

// Punctuation around a subtitle word. Listed instead of \p{P}, which Hermes
// doesn't support.
const EDGE_PUNCTUATION = /^[.,!?;:"'“”‘’«»…()[\]؟،؛·\-–—]+|[.,!?;:"'“”‘’«»…()[\]؟،؛·\-–—]+$/g;

export const stripPunctuation = (word: string): string => word.replace(EDGE_PUNCTUATION, '');

/** A line's words, numbered from 1 by their place here - the same split
 * SentenceRow shows and the server counts token positions with. */
export const splitWords = (text: string): string[] => {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/) : [];
};

// Where each word of `from` ended up in `to` (longest common subsequence),
// as {position in from: position in to}. Words that changed are left out.
const matchPositions = (from: string[], to: string[]): Map<number, number> => {
  const lengths = Array.from({ length: from.length + 1 }, () => new Array(to.length + 1).fill(0));
  for (let i = from.length - 1; i >= 0; i--) {
    for (let j = to.length - 1; j >= 0; j--) {
      lengths[i][j] = from[i] === to[j]
        ? lengths[i + 1][j + 1] + 1
        : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }
  const positions = new Map<number, number>();
  let i = 0;
  let j = 0;
  while (i < from.length && j < to.length) {
    if (from[i] === to[j]) positions.set(++i, ++j);
    else if (lengths[i + 1][j] >= lengths[i][j + 1]) i++;
    else j++;
  }
  return positions;
};

/**
 * The line's word links, for its text as it is now. After an edit, the words
 * that are still there keep their link. Those count as edited, because the new
 * text is another sentence for the server, without these links.
 */
export const getLineTokens = (line: DraftSubtitleLine): DraftToken[] => {
  const tokens = line.tokens ?? [];
  const oldText = line.tokensText ?? '';
  if (oldText.trim() === line.text.trim()) return tokens;

  const positions = matchPositions(splitWords(oldText), splitWords(line.text));
  return tokens.flatMap((token) => {
    const position = positions.get(token.position);
    return position ? [{ ...token, position, isEdited: !token.isSuggested }] : [];
  });
};

/** The line's fields after linking the word at `position` to `word`, or
 * removing its link (null). The full form stays, unless `expanded` is given. */
const setLineToken = (
  line: DraftSubtitleLine,
  position: number,
  word: DraftToken['word'],
  expanded?: string
): Pick<DraftSubtitleLine, 'tokens' | 'tokensText'> => {
  const tokens = getLineTokens(line);
  const old = tokens.find((token) => token.position === position);
  return {
    tokens: [
      ...tokens.filter((token) => token.position !== position),
      { position, word, isEdited: true, expanded: expanded ?? old?.expanded },
    ],
    tokensText: line.text,
  };
};

/** The lines after linking a word of `line`, or changing its full form. Lines
 * with the same text are one sentence for the server, so they share both. */
export const setTokenInLines = (
  lines: DraftSubtitleLine[],
  line: DraftSubtitleLine,
  position: number,
  word: DraftToken['word'],
  expanded?: string
): DraftSubtitleLine[] =>
  lines.map((l) => (l.text.trim() === line.text.trim() ? { ...l, ...setLineToken(l, position, word, expanded) } : l));

// The dictionary word to suggest among the ones spelled like `text`. A single
// letter is the letter only if it's the whole line ("و" is mostly "and").
// Then the same accents and vowel marks count, then the oldest word, like in
// backfill_tokens.py.
const pickSuggestion = (candidates: DictionaryWord[], text: string, isWholeLine: boolean) => {
  const rank = (word: DictionaryWord) => [
    (word.part_of_speech === 'letter') === isWholeLine ? 0 : 1,
    word.written_form.toLowerCase() === text.toLowerCase() ? 0 : 1,
    Number(word.id),
  ];
  return [...candidates].sort((a, b) => {
    const [rankA, rankB] = [rank(a), rank(b)];
    const i = rankA.findIndex((value, index) => value !== rankB[index]);
    return i === -1 ? 0 : rankA[i] - rankB[i];
  })[0];
};

/**
 * The line with a suggested link for every word that has none and is in the
 * dictionary exactly as it's written. Words whose link was removed stay
 * without one. `findWords` returns the dictionary words with a spelling.
 */
export const addSuggestions = (
  line: DraftSubtitleLine,
  findWords: (writtenForm: string) => DictionaryWord[]
): DraftSubtitleLine => {
  const tokens = getLineTokens(line);
  const taken = new Set(tokens.map((token) => token.position));
  const lineWords = splitWords(line.text);
  const suggestions = lineWords.flatMap((lineWord, index): DraftToken[] => {
    const position = index + 1;
    const text = stripPunctuation(lineWord);
    if (taken.has(position) || !text) return [];
    const word = pickSuggestion(findWords(text), text, lineWords.length === 1);
    return word
      ? [{ position, word: { id: Number(word.id), written_form: word.written_form }, isEdited: false, isSuggested: true }]
      : [];
  });
  return { ...line, tokens: [...tokens, ...suggestions], tokensText: line.text };
};
