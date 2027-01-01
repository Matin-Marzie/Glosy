import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Alert, View, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import { LANGUAGES_META } from '@/constants/SupportedLanguages';
import { useUserReels } from '@/context/UserReelsContext';
import { updateReelDialogue } from '@/api/reelCreation';
import { SubtitleEditor } from '@/components/create/sync-subtitles/SubtitleEditor';
import type { DraftSubtitleLine, DraftTranslation } from '@/types/createReel';
import type { Reel } from '@/types/dialogue';

const LANGUAGE_OPTIONS = Object.values(LANGUAGES_META);
const LANGUAGE_ID_BY_CODE: Record<string, number> = Object.fromEntries(
  LANGUAGE_OPTIONS.map((l) => [l.code, l.id])
);

const makeLineLocalId = () => `line-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
const makeTranslationLocalId = () => `translation-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

// Converts an already-published reel's dialogue sentences (server shape -
// one `translations` entry per language, keyed by language_code) into the
// flat DraftSubtitleLine/DraftTranslation shape SubtitleReviewPanel edits.
// The inverse of the `lines.map` reelCreation.js's updateReelDialogue sends.
const linesFromReel = (reel: Reel): DraftSubtitleLine[] => {
  if (!reel.dialogue) return [];
  return reel.dialogue.sentences
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((sentence) => ({
      localId: makeLineLocalId(),
      text: sentence.text,
      start_time_ms: sentence.start_time_ms,
      end_time_ms: sentence.end_time_ms,
      translations: (sentence.translations || [])
        .map((t): DraftTranslation | null => {
          const languageId = LANGUAGE_ID_BY_CODE[t.language_code];
          return languageId ? { localId: makeTranslationLocalId(), text: t.text, languageId } : null;
        })
        .filter((t): t is DraftTranslation => t !== null),
      tokens: [
        ...(sentence.tokens || []).map((token) => ({
          position: token.position,
          word: { id: token.word.id, written_form: token.word.written_form },
          isEdited: false,
          isSuggested: !!token.suggested,
          expanded: token.expanded,
        })),
        ...(sentence.unlinked_positions || []).map((position) => ({
          position,
          word: null,
          isEdited: false,
          expanded: sentence.unlinked_expanded?.[position],
        })),
      ],
      tokensText: sentence.text,
    }));
};

// Edit-existing-reel counterpart to (tabs)/create/sync-subtitles.tsx: the same
// editor, seeded from the reel's current dialogue.
export default function EditSubtitlesScreen() {
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userReels, updateUserReel } = useUserReels();

  const reel = useMemo(
    () => userReels.find((r: Reel) => r.id.toString() === id) || null,
    [userReels, id]
  );

  const [lines, setLines] = useState<DraftSubtitleLine[]>(() => (reel ? linesFromReel(reel) : []));
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = useCallback(async (linesToSave: DraftSubtitleLine[]) => {
    if (!reel) return;
    setIsSaving(true);
    try {
      const response = await updateReelDialogue(reel.id, linesToSave);
      updateUserReel(response.reel);
      router.back();
    } catch (error: any) {
      Alert.alert('Save failed', error.message || 'Something went wrong. Please try again.');
    } finally {
      setIsSaving(false);
    }
  }, [reel, updateUserReel, router]);

  if (!reel) {
    return (
      <View style={[styles.loading, isDark && { backgroundColor: DARK_COLORS.background }]}>
        <ActivityIndicator color={PRIMARY_COLOR} />
      </View>
    );
  }

  return (
    <SubtitleEditor
      videoUri={reel.url}
      reelLanguageId={reel.language?.id ?? reel.language_id ?? null}
      lines={lines}
      setLines={setLines}
      submitLabel="Save"
      isSubmitting={isSaving}
      onSubmit={handleSave}
    />
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center' },
});
