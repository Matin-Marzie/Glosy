import type { Sentence, SentenceWord } from '@/types/dialogue';
import { splitWords, stripPunctuation } from './draftTokens';

/** A line's words in reading order, each with what its popup shows. A word
 * without a link has a popup too. */
export const getSentenceWords = (sentence: Sentence): SentenceWord[] =>
  splitWords(sentence.text).map((text, index) => {
    const position = index + 1;
    const token = sentence.tokens?.find((t) => t.position === position);
    if (token) {
      return { text, popup: { id: token.word.id, written_form: token.word.written_form, expanded: token.expanded } };
    }
    const writtenForm = stripPunctuation(text);
    return {
      text,
      popup: writtenForm
        ? { id: null, written_form: writtenForm, expanded: sentence.unlinked_expanded?.[position] ?? null }
        : null,
    };
  });

/** The index of the word to open when going to that side of the shown one, or
 * -1 at the end of the line. The next word is on the right, but on the left in
 * Farsi. Words without a popup are skipped. */
export const findWordTowards = (
  words: SentenceWord[],
  index: number,
  side: 'left' | 'right',
  isRightToLeft: boolean
): number => {
  const step = (side === 'right') !== isRightToLeft ? 1 : -1;
  let next = index + step;
  while (words[next] && !words[next].popup) next += step;
  return words[next] ? next : -1;
};
