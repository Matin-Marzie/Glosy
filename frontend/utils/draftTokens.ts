import type { DraftSubtitleLine, DraftToken } from '@/types/createReel';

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
    return position ? [{ ...token, position, isEdited: true }] : [];
  });
};

/** The line's fields after linking the word at `position` to `word`, or
 * removing its link (null). */
const setLineToken = (
  line: DraftSubtitleLine,
  position: number,
  word: DraftToken['word']
): Pick<DraftSubtitleLine, 'tokens' | 'tokensText'> => ({
  tokens: [
    ...getLineTokens(line).filter((token) => token.position !== position),
    { position, word, isEdited: true },
  ],
  tokensText: line.text,
});

/** The lines after linking a word of `line`. Lines with the same text are one
 * sentence for the server, so they share their links. */
export const setTokenInLines = (
  lines: DraftSubtitleLine[],
  line: DraftSubtitleLine,
  position: number,
  word: DraftToken['word']
): DraftSubtitleLine[] =>
  lines.map((l) => (l.text.trim() === line.text.trim() ? { ...l, ...setLineToken(l, position, word) } : l));
