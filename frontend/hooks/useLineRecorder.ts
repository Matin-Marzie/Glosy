import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import type { VideoPlayer } from 'expo-video';
import { LANGUAGES_META } from '@/constants/SupportedLanguages';
import { useProgress } from '@/context/ProgressContext';
import type { DraftSubtitleLine, DraftTranslation } from '@/types/createReel';

const LANGUAGE_OPTIONS = Object.values(LANGUAGES_META);

const makeLineLocalId = () => `line-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
const makeTranslationLocalId = () => `translation-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

interface LineRecorderOptions {
  player: VideoPlayer;
  reelLanguageId: number | null;
  lines: DraftSubtitleLine[];
  onAddLine: (line: DraftSubtitleLine) => void;
  onRemoveLine: (localId: string) => void;
}

/**
 * The line being recorded in SubtitleRecordPanel: its text, translations and
 * the start and end marked on the playing video. Returns the props the panel
 * needs for it. Shared by the create and the edit subtitles screens.
 */
export const useLineRecorder = ({ player, reelLanguageId, lines, onAddLine, onRemoveLine }: LineRecorderOptions) => {
  const { userProgress } = useProgress() as { userProgress: any };

  // The reel's own subtitle language can't also be picked as a translation
  // language for one of its lines - translating a line into the language
  // it's already written in is meaningless.
  const defaultTranslationLanguageId = useMemo(() => {
    const languages: any[] = userProgress?.languages ?? [];
    const current = languages.find((l) => l.is_current_language) || languages[0];
    const id = current?.native_language?.id;
    if (id != null && Number(id) !== reelLanguageId) return Number(id);
    return LANGUAGE_OPTIONS.find((l) => l.id !== reelLanguageId)?.id ?? null;
  }, [userProgress, reelLanguageId]);

  const makeDefaultTranslations = useCallback((): DraftTranslation[] => {
    if (defaultTranslationLanguageId === null) return [];
    return [{ localId: makeTranslationLocalId(), text: '', languageId: defaultTranslationLanguageId }];
  }, [defaultTranslationLanguageId]);

  const [draftText, setDraftText] = useState('');
  const [draftTranslations, setDraftTranslations] = useState<DraftTranslation[]>([]);
  const [draftStartMs, setDraftStartMs] = useState<number | null>(null);
  const [draftEndMs, setDraftEndMs] = useState<number | null>(null);

  // Seeds the very first draft's translation row once we know which
  // language to default it to - later drafts get reseeded straight from
  // handleAddLine, this only covers the initial mount.
  const hasSeededDraftTranslations = useRef(false);
  useEffect(() => {
    if (!hasSeededDraftTranslations.current && defaultTranslationLanguageId !== null) {
      setDraftTranslations(makeDefaultTranslations());
      hasSeededDraftTranslations.current = true;
    }
  }, [defaultTranslationLanguageId, makeDefaultTranslations]);

  // Set by handlePlayRange when previewing a marked start/end range - read
  // from the timeUpdate listener below so playback auto-stops right at the
  // marked end instead of continuing to play past it.
  const playRangeEndMsRef = useRef<number | null>(null);
  useEffect(() => {
    const sub = player.addListener('timeUpdate', ({ currentTime }) => {
      if (playRangeEndMsRef.current !== null && (currentTime || 0) * 1000 >= playRangeEndMsRef.current) {
        playRangeEndMsRef.current = null;
        player.pause();
      }
    });
    return () => sub.remove();
  }, [player]);

  const handlePlayRange = useCallback(() => {
    if (draftStartMs === null || draftEndMs === null) return;
    playRangeEndMsRef.current = draftEndMs;
    player.currentTime = draftStartMs / 1000;
    player.play();
  }, [player, draftStartMs, draftEndMs]);

  const handleRestartRecording = useCallback(() => {
    setDraftStartMs(null);
    setDraftEndMs(null);
  }, []);

  const handleNudgeStart = useCallback((deltaMs: number) => {
    setDraftStartMs((prev) => (prev === null ? prev : Math.max(0, prev + deltaMs)));
  }, []);

  const handleNudgeEnd = useCallback((deltaMs: number) => {
    setDraftEndMs((prev) => (prev === null ? prev : Math.max(0, prev + deltaMs)));
  }, []);

  const handleMarkStart = useCallback(() => {
    playRangeEndMsRef.current = null;
    setDraftStartMs(Math.round(player.currentTime * 1000));
    player.play();
  }, [player]);

  const handleMarkEnd = useCallback(() => {
    if (player.playing) {
      setDraftEndMs(Math.round(player.currentTime * 1000));
      player.pause();
    } else {
      player.play();
    }
  }, [player]);

  const handleAddTranslation = useCallback(() => {
    setDraftTranslations((prev) => {
      const usedLanguageIds = new Set(prev.map((t) => t.languageId));
      const nextLanguageId =
        LANGUAGE_OPTIONS.find((l) => l.id !== reelLanguageId && !usedLanguageIds.has(l.id))?.id ?? null;
      if (nextLanguageId === null) return prev;
      return [...prev, { localId: makeTranslationLocalId(), text: '', languageId: nextLanguageId }];
    });
  }, [reelLanguageId]);

  const handleChangeTranslationText = useCallback((translationLocalId: string, text: string) => {
    setDraftTranslations((prev) => prev.map((t) => (t.localId === translationLocalId ? { ...t, text } : t)));
  }, []);

  const handleChangeTranslationLanguage = useCallback((translationLocalId: string, langId: number) => {
    setDraftTranslations((prev) =>
      prev.map((t) => (t.localId === translationLocalId ? { ...t, languageId: langId } : t))
    );
  }, []);

  const handleRemoveTranslation = useCallback((translationLocalId: string) => {
    setDraftTranslations((prev) => prev.filter((t) => t.localId !== translationLocalId));
  }, []);

  // Only lines recorded here can be undone, never the ones a published reel
  // already had. The last one recorded isn't always the last in the list.
  const [recordedIds, setRecordedIds] = useState<string[]>([]);
  const lastRecordedId = [...recordedIds].reverse().find((id) => lines.some((l) => l.localId === id));
  const handleUndoLast = useCallback(() => {
    if (lastRecordedId) onRemoveLine(lastRecordedId);
  }, [lastRecordedId, onRemoveLine]);

  const handleAddLine = useCallback(() => {
    if (!draftText.trim()) {
      Alert.alert('Add text', 'Type the subtitle text for this line before marking its end.');
      return;
    }
    if (draftStartMs === null || draftEndMs === null) {
      Alert.alert('Mark start and end', 'Mark the start and end of this line before adding it.');
      return;
    }
    if (draftEndMs <= draftStartMs) {
      Alert.alert('Invalid timing', 'The end of a line must come after its start. Keep the video playing forward before marking the end.');
      return;
    }

    const localId = makeLineLocalId();
    onAddLine({
      localId,
      text: draftText.trim(),
      translations: draftTranslations.filter((t) => t.text.trim() && t.languageId !== null),
      start_time_ms: draftStartMs,
      end_time_ms: draftEndMs,
    });
    setRecordedIds((prev) => [...prev, localId]);
    setDraftText('');
    setDraftTranslations(makeDefaultTranslations());
    setDraftStartMs(null);
    setDraftEndMs(null);
  }, [onAddLine, draftText, draftTranslations, draftStartMs, draftEndMs, makeDefaultTranslations]);

  return {
    draftText,
    onChangeDraftText: setDraftText,
    draftTranslations,
    onAddTranslation: handleAddTranslation,
    onChangeTranslationText: handleChangeTranslationText,
    onChangeTranslationLanguage: handleChangeTranslationLanguage,
    onRemoveTranslation: handleRemoveTranslation,
    reelLanguageId,
    languageOptions: LANGUAGE_OPTIONS,
    draftStartMs,
    draftEndMs,
    onMarkStart: handleMarkStart,
    onMarkEnd: handleMarkEnd,
    onPlayRange: handlePlayRange,
    onNudgeStart: handleNudgeStart,
    onNudgeEnd: handleNudgeEnd,
    onRestartRecording: handleRestartRecording,
    onAddLine: handleAddLine,
    lineCount: lines.length,
    onUndoLast: handleUndoLast,
    canUndo: !!lastRecordedId,
  };
};
