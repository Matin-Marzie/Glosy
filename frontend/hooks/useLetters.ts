import { useEffect, useMemo, useState } from 'react';
import { useProgress } from '@/context/ProgressContext';
import { getLettersByCode } from '@/api/letters';
import { getCachedByLanguage, refreshCachedByLanguage } from '@/utils/languageCache';
import { LANGUAGES_META } from '@/constants/SupportedLanguages';
/** Teaching data stored in letters.metadata (migration 0018); every key is optional. */
export type LetterMetadata = {
  name?: string;
  roman_name?: string;
  transliteration?: string;
  ipa?: string;
  sound_hint?: string;
  note?: string;
  section?: 'alphabet' | 'vowel_signs' | 'extra';
  forms?: string[];
};

export type Letter = {
  id: number | string;
  letter_sign: string;
  /** 'vowel' | 'consonant' | 'short_vowel' | 'long_vowel' | 'sign' */
  type: string;
  audio_url: string | null;
  image_url: string | null;
  word_id: number | string | null;
  metadata?: LetterMetadata | null;
};

const LETTERS_CACHE_KEY = 'letters_cache';

// Languages whose letters were already refreshed from the API this session -
// the cache is enough after that (the letters endpoint is rate limited).
const refreshedThisSession = new Set<string>();

/** The current learning language's letters (cached per language), shared by the grid and detail screens. */
export function useLetters() {
  const { userProgress } = useProgress();
  const [letters, setLetters] = useState<Letter[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // ProgressContext is untyped JS, so its value comes through as a bare Object.
  const languages = (userProgress as { languages?: any[] } | null)?.languages;
  const languageCode: string | undefined = useMemo(
    () => languages?.find((l) => l.is_current_language)?.learning_language?.code,
    [languages]
  );

  const isRTL = useMemo(
    () => Object.values(LANGUAGES_META).some((lang) => lang.code === languageCode && lang.rightToLeft),
    [languageCode]
  );

  useEffect(() => {
    if (!languageCode) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const fetchLetters = async () => {
      const res = await getLettersByCode(languageCode);
      return (res?.letters || []) as Letter[];
    };

    // Show the cached letters straight away, then revalidate in the
    // background: the cache lives a week, so without this, letter changes
    // (new letters, sounds) took up to a week to reach the app.
    getCachedByLanguage<Letter[]>(LETTERS_CACHE_KEY, languageCode, fetchLetters)
      .then((cached) => {
        if (cancelled) return;
        setLetters(cached);
        setLoading(false);
        if (refreshedThisSession.has(languageCode)) return;
        refreshCachedByLanguage(LETTERS_CACHE_KEY, languageCode, fetchLetters)
          .then((fresh) => {
            // Only a successful refresh counts - a failed one is retried on the next open.
            refreshedThisSession.add(languageCode);
            if (!cancelled && JSON.stringify(fresh) !== JSON.stringify(cached)) setLetters(fresh);
          })
          .catch(() => {
            // Offline or server error: keep showing the cached letters.
          });
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [languageCode]);

  return { letters, loading, error, languageCode, isRTL };
}
