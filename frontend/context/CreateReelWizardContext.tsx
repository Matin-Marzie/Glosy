import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { useAuth } from './AuthContext';
import type { DraftSubtitleLine, WizardImageAsset, WizardVideoAsset } from '../types/createReel';

const makeLocalId = () => `line-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

// The wizard's state is saved as a draft so a crash, a killed app or a failed
// publish doesn't lose the user's subtitles and translations. The text lives
// in AsyncStorage; the video and a picked thumbnail are copied into
// DRAFT_DIR, because the picker's own copies sit in the cache directory,
// which the OS may clear. The draft is removed after a successful publish,
// when the user discards it or picks a new video, and on logout.
const DRAFT_STORAGE_KEY = 'create_reel_draft';
const DRAFT_DIR = `${FileSystem.documentDirectory}reel-draft/`;
const DRAFT_VERSION = 1;
const SAVE_DEBOUNCE_MS = 400;

interface StoredDraft {
  version: number;
  videoAsset: WizardVideoAsset;
  thumbnailAsset: WizardImageAsset | null;
  lines: DraftSubtitleLine[];
  languageId: number | null;
  title: string;
}

const isStoredDraft = (data: any): data is StoredDraft =>
  data?.version === DRAFT_VERSION &&
  typeof data.videoAsset?.uri === 'string' &&
  Array.isArray(data.lines) &&
  typeof data.title === 'string';

const fileExtension = (uri: string, fallback: string) => {
  const match = /\.([a-z0-9]+)(?:\?.*)?$/i.exec(uri);
  return match ? `.${match[1]}` : fallback;
};

/**
 * Deletes the saved draft (text and files). Also used on logout, outside the
 * wizard's provider.
 */
export const clearCreateReelDraft = async () => {
  try {
    await AsyncStorage.removeItem(DRAFT_STORAGE_KEY);
    await FileSystem.deleteAsync(DRAFT_DIR, { idempotent: true });
  } catch (err) {
    console.warn('[createReelDraft] Failed to clear draft:', (err as Error)?.message);
  }
};

/**
 * Keeps a copy of a picked file inside DRAFT_DIR and returns its URI (null
 * while copying, or if there is no file). A URI already inside DRAFT_DIR - a
 * restored draft - is used as is. A copy is deleted only once it is replaced
 * or removed - never on unmount, since the saved draft still points at it.
 * `clearing` is awaited first, so a copy never lands in a directory that
 * reset() is still deleting.
 */
const useDraftFileCopy = (
  uri: string | null,
  prefix: string,
  fallbackExtension: string,
  enabled: boolean,
  clearing: React.MutableRefObject<Promise<void>>
) => {
  const [copyUri, setCopyUri] = useState<string | null>(null);
  const currentCopy = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) return;

    // The file changed or was removed: drop the copy of the previous one
    const previous = currentCopy.current;
    if (previous && previous !== uri) {
      FileSystem.deleteAsync(previous, { idempotent: true }).catch(() => {});
      currentCopy.current = null;
    }

    if (!uri) {
      setCopyUri(null);
      return;
    }
    if (uri.startsWith(DRAFT_DIR)) {
      currentCopy.current = uri;
      setCopyUri(uri);
      return;
    }

    let superseded = false;
    setCopyUri(null);
    (async () => {
      try {
        await clearing.current;
        await FileSystem.makeDirectoryAsync(DRAFT_DIR, { intermediates: true });
        const dest = `${DRAFT_DIR}${prefix}-${Date.now()}${fileExtension(uri, fallbackExtension)}`;
        await FileSystem.copyAsync({ from: uri, to: dest });
        if (superseded) {
          // Another file was picked (or the wizard reset) while copying
          FileSystem.deleteAsync(dest, { idempotent: true }).catch(() => {});
          return;
        }
        currentCopy.current = dest;
        setCopyUri(dest);
      } catch (err) {
        console.warn(`[createReelDraft] Failed to save ${prefix} file:`, (err as Error)?.message);
      }
    })();

    return () => {
      superseded = true;
    };
  }, [uri, prefix, fallbackExtension, enabled, clearing]);

  return copyUri;
};

interface CreateReelWizardContextType {
  videoAsset: WizardVideoAsset | null;
  setVideoAsset: (asset: WizardVideoAsset | null) => void;
  thumbnailAsset: WizardImageAsset | null;
  setThumbnailAsset: (asset: WizardImageAsset | null) => void;
  lines: DraftSubtitleLine[];
  addLine: (line: Omit<DraftSubtitleLine, 'localId'>) => void;
  updateLine: (localId: string, updates: Partial<Omit<DraftSubtitleLine, 'localId'>>) => void;
  removeLine: (localId: string) => void;
  languageId: number | null;
  setLanguageId: (id: number | null) => void;
  title: string;
  setTitle: (title: string) => void;
  /** Clears the wizard and deletes the saved draft. */
  reset: () => void;
  /** False until a saved draft (if any) has been restored. */
  isDraftLoaded: boolean;
}

const CreateReelWizardContext = createContext<CreateReelWizardContextType | null>(null);

export const CreateReelWizardProvider = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated } = useAuth();
  const [videoAsset, setVideoAsset] = useState<WizardVideoAsset | null>(null);
  const [thumbnailAsset, setThumbnailAsset] = useState<WizardImageAsset | null>(null);
  const [lines, setLines] = useState<DraftSubtitleLine[]>([]);
  const [languageId, setLanguageId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [isDraftLoaded, setIsDraftLoaded] = useState(false);
  const clearing = useRef<Promise<void>>(Promise.resolve());

  // Restore a saved draft once. A draft whose video file is gone can't be
  // continued (its subtitles are timed to that video), so it is dropped.
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(DRAFT_STORAGE_KEY);
        const draft = raw ? JSON.parse(raw) : null;
        if (!draft) return;
        if (!isStoredDraft(draft)) {
          await clearCreateReelDraft();
          return;
        }
        const videoInfo = await FileSystem.getInfoAsync(draft.videoAsset.uri);
        if (!videoInfo.exists) {
          console.warn('[createReelDraft] Saved video is missing, dropping the draft');
          await clearCreateReelDraft();
          return;
        }
        let thumbnail = draft.thumbnailAsset;
        if (thumbnail && !(await FileSystem.getInfoAsync(thumbnail.uri)).exists) {
          thumbnail = null;
        }
        setVideoAsset(draft.videoAsset);
        setThumbnailAsset(thumbnail);
        setLines(draft.lines);
        setLanguageId(draft.languageId);
        setTitle(draft.title);
      } catch (err) {
        console.warn('[createReelDraft] Failed to restore draft:', (err as Error)?.message);
      } finally {
        setIsDraftLoaded(true);
      }
    })();
  }, []);

  const videoCopyUri = useDraftFileCopy(videoAsset?.uri ?? null, 'video', '.mp4', isDraftLoaded, clearing);
  const thumbnailCopyUri = useDraftFileCopy(thumbnailAsset?.uri ?? null, 'thumbnail', '.jpg', isDraftLoaded, clearing);

  // Save the draft (debounced, since titles and subtitle text change on
  // every keystroke) once its files are safely copied.
  useEffect(() => {
    if (!isDraftLoaded || !videoAsset || !videoCopyUri) return;
    if (thumbnailAsset && !thumbnailCopyUri) return;

    const timeout = setTimeout(() => {
      const draft: StoredDraft = {
        version: DRAFT_VERSION,
        videoAsset: { ...videoAsset, uri: videoCopyUri },
        thumbnailAsset: thumbnailAsset && thumbnailCopyUri ? { ...thumbnailAsset, uri: thumbnailCopyUri } : null,
        lines,
        languageId,
        title,
      };
      AsyncStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft)).catch((err) => {
        console.warn('[createReelDraft] Failed to save draft:', err?.message);
      });
    }, SAVE_DEBOUNCE_MS);

    return () => clearTimeout(timeout);
  }, [isDraftLoaded, videoAsset, videoCopyUri, thumbnailAsset, thumbnailCopyUri, lines, languageId, title]);

  const addLine = useCallback((line: Omit<DraftSubtitleLine, 'localId'>) => {
    setLines((prev) => [...prev, { ...line, localId: makeLocalId() }]);
  }, []);

  const updateLine = useCallback((localId: string, updates: Partial<Omit<DraftSubtitleLine, 'localId'>>) => {
    setLines((prev) => prev.map((line) => (line.localId === localId ? { ...line, ...updates } : line)));
  }, []);

  const removeLine = useCallback((localId: string) => {
    setLines((prev) => prev.filter((line) => line.localId !== localId));
  }, []);

  const reset = useCallback(() => {
    setVideoAsset(null);
    setThumbnailAsset(null);
    setLines([]);
    setLanguageId(null);
    setTitle('');
    clearing.current = clearing.current.then(clearCreateReelDraft);
  }, []);

  // Logging out clears the draft (useLogout also deletes the stored copy).
  // Only on the change from signed in to signed out - isAuthenticated starts
  // false while auth loads, which must not wipe a saved draft.
  const wasAuthenticated = useRef(isAuthenticated);
  useEffect(() => {
    if (wasAuthenticated.current && !isAuthenticated) reset();
    wasAuthenticated.current = isAuthenticated;
  }, [isAuthenticated, reset]);

  const value = useMemo(
    () => ({
      videoAsset,
      setVideoAsset,
      thumbnailAsset,
      setThumbnailAsset,
      lines,
      addLine,
      updateLine,
      removeLine,
      languageId,
      setLanguageId,
      title,
      setTitle,
      reset,
      isDraftLoaded,
    }),
    [videoAsset, thumbnailAsset, lines, addLine, updateLine, removeLine, languageId, title, reset, isDraftLoaded]
  );

  return <CreateReelWizardContext.Provider value={value}>{children}</CreateReelWizardContext.Provider>;
};

export const useCreateReelWizard = () => {
  const context = useContext(CreateReelWizardContext);
  if (!context) {
    throw new Error('useCreateReelWizard must be used within a CreateReelWizardProvider');
  }
  return context;
};
