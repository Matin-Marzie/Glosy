import React, { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useCreateReelWizard } from '@/context/CreateReelWizardContext';
import { useUserReels } from '@/context/UserReelsContext';
import { createReel } from '@/api/reelCreation';
import type { DraftSubtitleLine } from '@/types/createReel';
import { SubtitleEditor } from '@/components/create/sync-subtitles/SubtitleEditor';

export default function SyncSubtitlesScreen() {
  const router = useRouter();
  const { videoAsset, thumbnailAsset, lines, setLines, languageId, title, reset } = useCreateReelWizard();
  const { prependUserReel } = useUserReels();
  const [isPublishing, setIsPublishing] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!videoAsset) {
      router.replace('/(tabs)/create');
    }
  }, [videoAsset, router]);

  const handlePublish = useCallback(async (linesToSave: DraftSubtitleLine[]) => {
    if (!videoAsset || !languageId) return;

    setIsPublishing(true);
    setProgress(0);

    try {
      const response = await createReel(
        {
          video: videoAsset,
          thumbnail: thumbnailAsset,
          title: title.trim() || null,
          languageId,
          lines: linesToSave,
        },
        (event: any) => {
          if (event?.total) {
            setProgress(event.loaded / event.total);
          }
        }
      );

      // reels-service's POST /reel now returns the full reel (dialogue
      // sentences/tokens/translations + stats + user_interaction included,
      // same shape as GET /reels), so it can be prepended as-is without
      // waiting for the next login's fetch to surface it.
      prependUserReel(response.reel);
      reset();
      router.replace('/(tabs)/profile');
    } catch (error: any) {
      Alert.alert('Publish failed', error.message || 'Something went wrong. Please try again.');
    } finally {
      setIsPublishing(false);
    }
  }, [videoAsset, thumbnailAsset, languageId, title, prependUserReel, reset, router]);

  if (!videoAsset) return null;

  return (
    <SubtitleEditor
      videoUri={videoAsset.uri}
      reelLanguageId={languageId}
      lines={lines}
      setLines={setLines}
      submitLabel="Publish"
      isSubmitting={isPublishing}
      progress={progress}
      onSubmit={handlePublish}
    />
  );
}
