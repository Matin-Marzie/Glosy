import { createContext, useContext, useEffect } from 'react';
import { getKnownTranslations } from '../api/user';
import { STORAGE_KEYS, validators } from '../constants/defaults';
import { LANGUAGES_META } from '../constants/SupportedLanguages';
import { usePersistedState } from '../hooks/usePersistedState';
import { localDate } from '../utils/streak';
import { useAuth } from './AuthContext';
import { useNetwork } from './NetworkContext';
import { useProgress } from './ProgressContext';

const NONE = {};

/**
 * Translations of the current language's words that the user knows from the
 * other languages they learn, e.g. the Greek for Farsi words:
 * { languageCode: { wordId: 'translation, translation' } }
 *
 * @type {import('react').Context<Object<string, Object<string, string>>>}
 */
const KnownTranslationsContext = createContext(NONE);

/**
 * Read from the server when the user's languages change, and once a day for
 * words learned on another device. The other languages' vocabulary can't
 * change here without switching to them, so that is often enough. Kept on the
 * phone to work offline. Guests have one language, so there's nothing to read.
 */
export const KnownTranslationsProvider = ({ children }) => {
  const { userProgress, isProgressLoaded } = useProgress();
  const { isOnline } = useNetwork();
  const { isAuthenticated } = useAuth();
  const { value: saved, setValue: setSaved, isLoaded } = usePersistedState(
    STORAGE_KEYS.KNOWN_TRANSLATIONS, null, validators.knownTranslations,
  );

  const languages = userProgress?.languages ?? [];
  const current = languages.find((l) => l.is_current_language);
  const currentId = current?.id ?? null;
  const shownCodes = [current?.learning_language?.code, current?.native_language?.code];
  const otherIds = languages
    .filter((l) => !shownCodes.includes(l.learning_language?.code))
    .map((l) => Number(l.id))
    .sort((a, b) => a - b);
  // The current language and the others, by user_languages id (unique to an
  // account); null when there is no other language to know words from
  const languagesKey = currentId != null && otherIds.length > 0 ? `${currentId}:${otherIds.join(',')}` : null;

  const isSavedCurrent = languagesKey !== null && saved?.languagesKey === languagesKey;
  const fetchedOn = isSavedCurrent ? saved.fetchedOn : null;

  useEffect(() => {
    if (!isAuthenticated || !isOnline || !isProgressLoaded || !isLoaded || languagesKey === null) return;
    const today = localDate();
    if (fetchedOn === today) return;

    let isCancelled = false;
    getKnownTranslations()
      .then((data) => {
        if (isCancelled || Number(data.user_languages_id) !== Number(currentId)) return;
        setSaved({ languagesKey, fetchedOn: today, translations: data.known_translations });
      })
      .catch((err) => {
        // Keep what is saved, and try again next time
        console.warn('[KnownTranslations] Fetch failed:', err?.message);
      });
    return () => { isCancelled = true; };
  }, [isAuthenticated, isOnline, isProgressLoaded, isLoaded, languagesKey, currentId, fetchedOn, setSaved]);

  return (
    <KnownTranslationsContext.Provider value={isSavedCurrent ? saved.translations : NONE}>
      {children}
    </KnownTranslationsContext.Provider>
  );
};

/**
 * The translations of one word that the user knows, one entry per language
 * @param {string|number|null|undefined} wordId
 * @returns {{ code: string, name: string, text: string }[]}
 */
export const useKnownTranslations = (wordId) => {
  const translations = useContext(KnownTranslationsContext);
  return Object.values(LANGUAGES_META)
    .map(({ code, name }) => ({ code, name, text: translations[code]?.[wordId] }))
    .filter(({ text }) => text);
};
