import AsyncStorage from '@react-native-async-storage/async-storage';

// Caches per-language reference data (letters, grammar videos, ...) in
// AsyncStorage so a screen doesn't hit the backend every time it opens.
// Each entry is tied to the language it was fetched for: if the user's
// current learning language changes, or the entry is older than a week,
// it is refetched.
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

type CacheEntry<T> = { languageCode: string; fetchedAt: number; data: T };

export async function getCachedByLanguage<T>(
  key: string,
  languageCode: string,
  fetcher: () => Promise<T>,
  ttlMs: number = ONE_WEEK_MS
): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) {
      const cached: CacheEntry<T> = JSON.parse(raw);
      if (
        cached?.languageCode === languageCode &&
        cached.data !== undefined &&
        cached.fetchedAt &&
        Date.now() - cached.fetchedAt <= ttlMs
      ) {
        return cached.data;
      }
    }
  } catch {
    // Unreadable or corrupt cache - fall through to a fresh fetch.
  }

  const data = await fetcher();

  try {
    const entry: CacheEntry<T> = { languageCode, fetchedAt: Date.now(), data };
    await AsyncStorage.setItem(key, JSON.stringify(entry));
  } catch (err) {
    console.warn(`[languageCache] Failed to cache ${key}:`, (err as Error)?.message);
  }

  return data;
}

/**
 * Fetches fresh data and stores it as the cache entry for `languageCode`,
 * whatever the age of the current entry. Used to revalidate in the
 * background after showing cached data.
 */
export async function refreshCachedByLanguage<T>(
  key: string,
  languageCode: string,
  fetcher: () => Promise<T>
): Promise<T> {
  const data = await fetcher();
  try {
    const entry: CacheEntry<T> = { languageCode, fetchedAt: Date.now(), data };
    await AsyncStorage.setItem(key, JSON.stringify(entry));
  } catch (err) {
    console.warn(`[languageCache] Failed to cache ${key}:`, (err as Error)?.message);
  }
  return data;
}
