import AsyncStorage from '@react-native-async-storage/async-storage';

// Android can write an AsyncStorage value of any size, but fails to read one
// back above about 2 MB (a row must fit SQLite's CursorWindow). A vocabulary
// passes that at around 8,500 words, so larger values are split over several
// keys. The limit is in bytes and a character takes up to 3, so this leaves room.
const CHUNK_LENGTH = 500_000;

const chunkKey = (key, index) => `${key}:chunk:${index}`;

const splitIntoChunks = (value) => {
  const chunks = [];
  let start = 0;
  while (start < value.length) {
    let end = start + CHUNK_LENGTH;
    // Never cut an emoji's two halves apart: neither can be stored alone
    const last = value.charCodeAt(end - 1);
    if (last >= 0xd800 && last <= 0xdbff) end -= 1;
    chunks.push(value.slice(start, end));
    start = end;
  }
  return chunks;
};

/**
 * AsyncStorage.setItem for values of any size. Small ones are stored as usual;
 * for a large one, `key` holds { chunkCount } and the pieces have their own
 * keys, all written together so they always match.
 */
export const setLargeItem = async (key, value) => {
  if (value.length <= CHUNK_LENGTH) {
    await AsyncStorage.setItem(key, value);
    return;
  }
  const chunks = splitIntoChunks(value);
  await AsyncStorage.multiSet([
    [key, JSON.stringify({ chunkCount: chunks.length })],
    ...chunks.map((chunk, i) => [chunkKey(key, i), chunk]),
  ]);
};

/** AsyncStorage.getItem for values stored with setLargeItem. */
export const getLargeItem = async (key) => {
  const value = await AsyncStorage.getItem(key);
  const chunkCount = value?.match(/^\{"chunkCount":(\d+)\}$/)?.[1];
  if (!chunkCount) return value;

  const keys = Array.from({ length: Number(chunkCount) }, (_, i) => chunkKey(key, i));
  const chunks = new Map(await AsyncStorage.multiGet(keys));
  if (keys.some((k) => chunks.get(k) == null)) throw new Error(`Missing part of ${key}`);
  return keys.map((k) => chunks.get(k)).join('');
};
