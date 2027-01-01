import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Alert, Keyboard } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePreventRemove } from 'expo-router';
import { useVideoPlayer } from 'expo-video';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS } from '@/constants/App';
import { LANGUAGES_META } from '@/constants/SupportedLanguages';
import { useLineRecorder } from '@/hooks/useLineRecorder';
import { useReelDictionary } from '@/hooks/useReelDictionary';
import { addSuggestions, setTokenInLines } from '@/utils/draftTokens';
import { insertLine } from '@/utils/insertLine';
import type { DraftSubtitleLine, DraftToken } from '@/types/createReel';
import { LineWordsBottomSheetModal } from './LineWordsBottomSheetModal';
import { SubtitleRecordPanel } from './SubtitleRecordPanel';
import { SubtitleReviewPanel } from './SubtitleReviewPanel';
import { SubtitleVideoPreview } from './SubtitleVideoPreview';

const LANGUAGE_OPTIONS = Object.values(LANGUAGES_META);

const makeTranslationLocalId = () => `translation-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

interface SubtitleEditorProps {
  videoUri: string | null;
  reelLanguageId: number | null;
  lines: DraftSubtitleLine[];
  setLines: React.Dispatch<React.SetStateAction<DraftSubtitleLine[]>>;
  submitLabel: string;
  isSubmitting: boolean;
  // The upload's progress (0-1); without it, only a spinner is shown
  progress?: number;
  // Called once the lines are valid, with the suggested word links added
  onSubmit: (lines: DraftSubtitleLine[]) => void;
}

// The subtitles of a reel, over its video: a panel to record new lines and one
// to review and change them. Used to create a reel and to edit a published one;
// the screens own the lines and what submitting does.
export function SubtitleEditor({
  videoUri,
  reelLanguageId,
  lines,
  setLines,
  submitLabel,
  isSubmitting,
  progress,
  onSubmit,
}: SubtitleEditorProps) {
  const isDark = useColorScheme() === 'dark';
  // Nothing to review yet in a new reel
  const [phase, setPhase] = useState<'record' | 'review'>(() => (lines.length > 0 ? 'review' : 'record'));
  const [currentTimeMs, setCurrentTimeMs] = useState(0);

  const player = useVideoPlayer(videoUri, (p) => {
    p.loop = false;
  });

  useEffect(() => {
    player.timeUpdateEventInterval = 0.1;
    const sub = player.addListener('timeUpdate', ({ currentTime }) => {
      setCurrentTimeMs((currentTime || 0) * 1000);
    });
    return () => sub.remove();
  }, [player]);

  // While recording, going back (header, swipe or Android button) returns to
  // the lines instead of leaving the screen
  usePreventRemove(phase === 'record' && lines.length > 0, () => setPhase('review'));

  const updateLine = useCallback(
    (localId: string, update: (line: DraftSubtitleLine) => Partial<DraftSubtitleLine>) => {
      setLines((prev) => prev.map((line) => (line.localId === localId ? { ...line, ...update(line) } : line)));
    },
    [setLines]
  );

  const handleAddLine = useCallback(
    (line: DraftSubtitleLine) => setLines((prev) => insertLine(prev, line)),
    [setLines]
  );

  const handleRemoveLine = useCallback(
    (localId: string) => setLines((prev) => prev.filter((line) => line.localId !== localId)),
    [setLines]
  );

  const recorder = useLineRecorder({
    player,
    reelLanguageId,
    lines,
    onAddLine: handleAddLine,
    onRemoveLine: handleRemoveLine,
  });

  const handleSeekToLine = useCallback(
    (line: DraftSubtitleLine) => {
      player.currentTime = line.start_time_ms / 1000;
      player.play();
    },
    [player]
  );

  const currentReviewIndex = useMemo(() => {
    return lines.findIndex((line, i) => {
      const effectiveEnd = line.end_time_ms ?? lines[i + 1]?.start_time_ms ?? Infinity;
      return currentTimeMs >= line.start_time_ms && currentTimeMs <= effectiveEnd;
    });
  }, [lines, currentTimeMs]);

  const handleNudge = useCallback(
    ({ localId }: DraftSubtitleLine, field: 'start_time_ms' | 'end_time_ms', deltaMs: number) =>
      updateLine(localId, (line) => ({ [field]: Math.max(0, line[field] + deltaMs) })),
    [updateLine]
  );

  const handleChangeText = useCallback(
    (localId: string, text: string) => updateLine(localId, () => ({ text })),
    [updateLine]
  );

  const handleAddTranslation = useCallback(
    (localId: string) =>
      updateLine(localId, ({ translations }) => {
        const usedLanguageIds = new Set(translations.map((t) => t.languageId));
        const next = LANGUAGE_OPTIONS.find((l) => l.id !== reelLanguageId && !usedLanguageIds.has(l.id));
        if (!next) return {};
        return { translations: [...translations, { localId: makeTranslationLocalId(), text: '', languageId: next.id }] };
      }),
    [reelLanguageId, updateLine]
  );

  const handleChangeTranslationText = useCallback(
    (localId: string, translationLocalId: string, text: string) =>
      updateLine(localId, ({ translations }) => ({
        translations: translations.map((t) => (t.localId === translationLocalId ? { ...t, text } : t)),
      })),
    [updateLine]
  );

  const handleChangeTranslationLanguage = useCallback(
    (localId: string, translationLocalId: string, languageId: number) =>
      updateLine(localId, ({ translations }) => ({
        translations: translations.map((t) => (t.localId === translationLocalId ? { ...t, languageId } : t)),
      })),
    [updateLine]
  );

  const handleRemoveTranslation = useCallback(
    (localId: string, translationLocalId: string) =>
      updateLine(localId, ({ translations }) => ({
        translations: translations.filter((t) => t.localId !== translationLocalId),
      })),
    [updateLine]
  );

  const reelLanguage = LANGUAGE_OPTIONS.find((l) => l.id === reelLanguageId) ?? null;
  // Loaded with the screen, not with the words sheet: the suggestions are saved
  // even if the sheet is never opened
  const dictionary = useReelDictionary(reelLanguage?.code ?? null);
  const { findWords } = dictionary;
  const wordsSheetRef = useRef<BottomSheetModal>(null);
  const [wordsLineId, setWordsLineId] = useState<string | null>(null);
  const handleOpenWords = useCallback(
    (localId: string) => {
      Keyboard.dismiss();
      player.pause();
      setWordsLineId(localId);
      wordsSheetRef.current?.present();
    },
    [player]
  );

  const handleChangeToken = useCallback(
    (line: DraftSubtitleLine, position: number, word: DraftToken['word'], expanded?: string) =>
      setLines((prev) => setTokenInLines(prev, line, position, word, expanded)),
    [setLines]
  );

  const handleAddAnotherLine = useCallback(() => {
    player.pause();
    setPhase('record');
  }, [player]);

  const handleSubmit = useCallback(() => {
    if (lines.length === 0) {
      Alert.alert('Add a line', 'A reel needs at least one subtitle line.');
      return;
    }
    const hasInvalid = lines.some((l) => l.end_time_ms <= l.start_time_ms || !l.text.trim());
    if (hasInvalid) {
      Alert.alert('Fix line timings', 'Every line needs text and an end time after its start time.');
      return;
    }
    // Mirrors reels-service's SubtitleLineIn.check_line - catches this
    // before the request round-trip, including duplicates already baked
    // into a line's translations from how it loaded (e.g. legacy data).
    const duplicateIndex = lines.findIndex((l) => {
      const languageIds = l.translations.filter((t) => t.text.trim()).map((t) => t.languageId);
      return new Set(languageIds).size !== languageIds.length;
    });
    if (duplicateIndex !== -1) {
      Alert.alert(
        'Fix a translation',
        `Line ${duplicateIndex + 1} has two translations in the same language. Remove or change one of them.`
      );
      return;
    }
    onSubmit(lines.map((line) => addSuggestions(line, findWords)));
  }, [lines, findWords, onSubmit]);

  return (
    <SafeAreaView edges={['bottom']} style={[styles.container, isDark && { backgroundColor: DARK_COLORS.background }]}>
      <SubtitleVideoPreview player={player} />

      {phase === 'record' ? (
        <SubtitleRecordPanel {...recorder} isDark={isDark} onReview={() => setPhase('review')} />
      ) : (
        <SubtitleReviewPanel
          isDark={isDark}
          lines={lines}
          currentReviewIndex={currentReviewIndex}
          isPublishing={isSubmitting}
          progress={progress ?? 0}
          showProgressPercent={progress !== undefined}
          publishLabel={submitLabel}
          onSeekToLine={handleSeekToLine}
          onChangeText={handleChangeText}
          onAddTranslation={handleAddTranslation}
          onChangeTranslationText={handleChangeTranslationText}
          onChangeTranslationLanguage={handleChangeTranslationLanguage}
          onRemoveTranslation={handleRemoveTranslation}
          reelLanguageId={reelLanguageId}
          languageOptions={LANGUAGE_OPTIONS}
          onNudge={handleNudge}
          onRemoveLine={handleRemoveLine}
          onOpenWords={handleOpenWords}
          onAddAnotherLine={handleAddAnotherLine}
          onPublish={handleSubmit}
        />
      )}

      <LineWordsBottomSheetModal
        ref={wordsSheetRef}
        lines={lines}
        lineId={wordsLineId}
        onChangeLine={setWordsLineId}
        languageCode={reelLanguage?.code ?? null}
        dictionary={dictionary}
        languageName={reelLanguage?.name ?? ''}
        isRightToLeft={!!reelLanguage?.rightToLeft}
        isDark={isDark}
        onChangeToken={handleChangeToken}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
});
