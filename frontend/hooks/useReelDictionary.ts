import { useEffect, useState } from 'react';
import { getDictionaryByCodes } from '@/api/dictionary';
import { expandDictionaryPayload, useDictionaryContext } from '@/context/DictionaryContext';
import { useProgress } from '@/context/ProgressContext';
import { getNativeLanguageCode } from '@/utils/resolveReelTranslations';

export interface DictionaryWord {
  // A string: node-postgres returns bigint columns that way
  id: string | number;
  written_form: string;
  part_of_speech: string | null;
  level: string | null;
  translations?: string[] | null;
}

const NO_WORDS: DictionaryWord[] = [];

/**
 * The dictionary of a reel's language: the loaded one if the user is learning
 * that language, otherwise downloaded and kept while the screen is open.
 * Nothing is loaded while languageCode is null.
 */
export const useReelDictionary = (languageCode: string | null) => {
  const { dictionary } = useDictionaryContext() as { dictionary: any };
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

  return {
    words,
    translationCode,
    isLoading: needsDownload && !error,
    error: needsDownload && error,
    retry: () => setAttempt((n) => n + 1),
  };
};
