import { useCallback, useEffect, useMemo, useState } from 'react';
import { getDictionaryByCodes } from '@/api/dictionary';
import { expandDictionaryPayload, useDictionaryContext } from '@/context/DictionaryContext';
import { useProgress } from '@/context/ProgressContext';
import type { DictionaryWord } from '@/utils/draftTokens';
import { normalizeWord } from '@/utils/wordNormalizer';
import { getNativeLanguageCode } from '@/utils/resolveReelTranslations';

const NO_WORDS: DictionaryWord[] = [];

/**
 * The dictionary of a reel's language: the loaded one if the user is learning
 * that language, otherwise downloaded and kept while the screen is open.
 * Nothing is loaded while languageCode is null.
 */
export const useReelDictionary = (languageCode: string | null) => {
  const { dictionary, getWordsByWrittenForm } = useDictionaryContext() as unknown as {
    dictionary: any;
    getWordsByWrittenForm: (writtenForm: string) => DictionaryWord[];
  };
  const { userProgress } = useProgress();
  const nativeLanguageCode: string = getNativeLanguageCode(userProgress);
  const languages: any[] = (userProgress as any)?.languages ?? [];
  const current = languages.find((l) => l.is_current_language) || languages[0];
  // A dictionary has no translations into its own language, so a reel in the
  // user's native language gets the ones in the language they're learning
  const translationCode: string = nativeLanguageCode === languageCode
    ? current?.learning_language?.code ?? nativeLanguageCode
    : nativeLanguageCode;

  const [downloaded, setDownloaded] = useState<{ key: string; words: DictionaryWord[] } | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const key = `${languageCode}:${translationCode}`;
  const isCurrent = !!languageCode && dictionary?.language_code === languageCode;
  const needsDownload = !!languageCode && !isCurrent && downloaded?.key !== key;

  useEffect(() => {
    if (!needsDownload) return;
    let isCancelled = false;
    setError(false);
    getDictionaryByCodes(languageCode, translationCode)
      .then((res: any) => {
        if (!isCancelled) setDownloaded({ key, words: expandDictionaryPayload(res).words });
      })
      .catch(() => {
        if (!isCancelled) setError(true);
      });
    return () => {
      isCancelled = true;
    };
  }, [needsDownload, languageCode, translationCode, key, attempt]);

  const words: DictionaryWord[] = isCurrent
    ? dictionary.words
    : downloaded?.key === key ? downloaded.words : NO_WORDS;

  // The loaded dictionary is already indexed by its context
  const downloadedByForm = useMemo(() => {
    const map = new Map<string, DictionaryWord[]>();
    if (isCurrent || !languageCode) return map;
    for (const word of words) {
      const form = normalizeWord(word.written_form, languageCode);
      const sameForm = map.get(form);
      if (sameForm) sameForm.push(word);
      else map.set(form, [word]);
    }
    return map;
  }, [isCurrent, words, languageCode]);

  /** The words with this spelling, ignoring case, accents and vowel marks. */
  const findWords = useCallback(
    (writtenForm: string): DictionaryWord[] =>
      isCurrent
        ? getWordsByWrittenForm(writtenForm)
        : downloadedByForm.get(normalizeWord(writtenForm, languageCode ?? '')) ?? NO_WORDS,
    [isCurrent, getWordsByWrittenForm, downloadedByForm, languageCode]
  );

  return {
    words,
    findWords,
    translationCode,
    isLoading: needsDownload && !error,
    error: needsDownload && error,
    retry: () => setAttempt((n) => n + 1),
  };
};

export type ReelDictionary = ReturnType<typeof useReelDictionary>;
