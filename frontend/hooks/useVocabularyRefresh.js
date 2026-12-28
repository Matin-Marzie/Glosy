import { useEffect, useRef } from 'react';
import { getCurrentUser } from '../api/user';
import { STORAGE_KEYS } from '../constants/defaults';
import { useVocabularyContext } from '../context/VocabularyContext';
import { expandUserVocabulary } from '../utils/expandVocabulary';
import { localDate } from '../utils/streak';
import { usePersistedState } from './usePersistedState';
import { VOCABULARY_ACTIONS } from './useVocabulary';

const isEmpty = (changes) => Object.values(changes).every((entries) => Object.keys(entries).length === 0);

/**
 * Reads the current language's vocabulary from the server once a day, so
 * words reviewed, added or removed on another device show here too. Syncing
 * only sends this phone's changes, and otherwise the vocabulary is only
 * loaded when logging in or switching language.
 *
 * @param {boolean} enabled - signed in and online
 * @param {number|string|null} userLanguagesId - the current language
 * @param {() => Promise<boolean>} forceSync
 */
export const useVocabularyRefresh = (enabled, userLanguagesId, forceSync) => {
  const { userVocabulary, vocabularyChanges, vocabularyDispatch } = useVocabularyContext();
  const { value: fetchedOn, setValue: setFetchedOn, isLoaded } = usePersistedState(STORAGE_KEYS.VOCABULARY_FETCHED_ON, null);

  const latest = useRef(null);
  latest.current = { userVocabulary, vocabularyChanges, userLanguagesId, enabled };
  const isRefreshing = useRef(false);

  useEffect(() => {
    if (!enabled || !isLoaded || userLanguagesId == null) return;
    const today = `${userLanguagesId}:${localDate()}`;
    if (fetchedOn === today || isRefreshing.current) return;

    isRefreshing.current = true;
    (async () => {
      try {
        // This phone's changes go first, or the server's copy would undo them
        if (!(await forceSync())) return;
        const before = latest.current.userVocabulary;
        const data = await getCurrentUser({ silent: true });
        const serverLanguage = data.user_progress.languages.find((l) => l.is_current_language);

        // A word reviewed, or a language switched or an account left, while
        // waiting: the answer is out of date. Tried again next time.
        const now = latest.current;
        if (
          !now.enabled ||
          now.userVocabulary !== before ||
          !isEmpty(now.vocabularyChanges) ||
          Number(now.userLanguagesId) !== Number(userLanguagesId) ||
          Number(serverLanguage?.id) !== Number(userLanguagesId)
        ) return;

        vocabularyDispatch({ type: VOCABULARY_ACTIONS.SET, payload: expandUserVocabulary(data.user_vocabulary) });
        setFetchedOn(today);
      } catch {
        // Offline or the server is busy: keep the saved vocabulary, and try
        // again next time
      } finally {
        isRefreshing.current = false;
      }
    })();
  }, [enabled, isLoaded, userLanguagesId, fetchedOn, forceSync, vocabularyDispatch, setFetchedOn]);
};
