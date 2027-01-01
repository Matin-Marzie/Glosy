import apiClient from './client.js';
import reelsClient from './reelsClient.js';
import { getLineTokens } from '../utils/draftTokens';
import * as FileSystem from 'expo-file-system/legacy';
import * as VideoThumbnails from 'expo-video-thumbnails';

// `label` ('video' / 'thumbnail') names the file in any error, so a failed
// publish says which of the two uploads broke.
const uploadToCdn = async (asset, presigned, contentType, label) => {
  // The device sends bytes directly to R2; the API never receives the media body.
  let upload;
  try {
    upload = await FileSystem.uploadAsync(presigned.url, asset.uri, {
      httpMethod: 'PUT',
      uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
      headers: { 'Content-Type': contentType },
    });
  } catch (err) {
    console.warn(`[createReel] ${label} upload failed for ${asset.uri}:`, err?.message);
    throw new Error(`${label} upload failed: ${err?.message}`);
  }
  if (upload.status < 200 || upload.status >= 300) {
    throw new Error(`${label} upload failed (${upload.status}): ${upload.body || 'Cloudflare R2 rejected the upload'}`);
  }
};

// Uploads a small local file by reading it into a Blob with React Native's
// own networking instead of FileSystem.uploadAsync. Used for the generated
// thumbnail: in Expo Go, expo-video-thumbnails writes to Expo Go's shared
// cache/VideoThumbnails rather than the project's scoped
// cache/ExperienceData/... directory, and FileSystem's permission check then
// rejects it as "isn't readable" - even though the app created it. RN reads
// the file through Android's ContentResolver (and natively on iOS), which
// has no such check. Loads the whole file into memory, so keep it to small
// files - videos still go through uploadToCdn.
const uploadSmallFileToCdn = async (asset, presigned, contentType, label, blob) => {
  let response;
  try {
    const body = blob ?? (await (await fetch(asset.uri)).blob());
    response = await fetch(presigned.url, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body,
    });
  } catch (err) {
    console.warn(`[createReel] ${label} upload failed for ${asset.uri}:`, err?.message);
    throw new Error(`${label} upload failed: ${err?.message}`);
  }
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`${label} upload failed (${response.status}): ${body || 'Cloudflare R2 rejected the upload'}`);
  }
};

/** A subtitle line the way reels-service takes it. Only the word links that
 * were changed are sent - the others stay as they are. */
const toLinePayload = (line, index) => ({
  position: index + 1,
  text: line.text,
  translations: line.translations
    .filter((t) => t.text.trim() && t.languageId)
    .map((t) => ({ text: t.text.trim(), translation_language_id: t.languageId })),
  start_time_ms: line.start_time_ms,
  end_time_ms: line.end_time_ms,
  tokens: getLineTokens(line)
    .filter((token) => token.isEdited)
    .map((token) => ({ position: token.position, word_id: token.word?.id ?? null, expanded: token.expanded ?? null })),
  suggested_tokens: getLineTokens(line)
    .filter((token) => token.isSuggested && token.word)
    .map((token) => ({ position: token.position, word_id: token.word.id })),
});

/**
 * Upload a video and its synced subtitle lines to create a new reel.
 * Uses `reelsClient` (the reels-service on REELS_API_BASE_URL) - reel
 * creation lives there alongside the rest of the reels domain, not on the
 * main Node backend (`apiClient`), which still owns delete/report/like/save.
 * @param {Object} params
 * @param {import('../types/createReel').WizardVideoAsset} params.video
 * @param {import('../types/createReel').WizardImageAsset|null} [params.thumbnail] - Optional cover image; when omitted, the phone extracts one from the video.
 * @param {string|null} params.title
 * @param {number} params.languageId
 * @param {import('../types/createReel').DraftSubtitleLine[]} params.lines
 * @param {(progressEvent: any) => void} [onUploadProgress]
 * @returns {Promise<import('../types/createReel').CreateReelResponse>}
 */
export const createReel = async (
  { video, thumbnail, title, languageId, lines },
  onUploadProgress
) => {
  try {
    let uploadThumbnail = thumbnail;
    if (!uploadThumbnail) {
      // Generate the fallback cover locally so large videos stay off the API server.
      const generated = await VideoThumbnails.getThumbnailAsync(video.uri, { time: 100 });
      uploadThumbnail = {
        uri: generated.uri,
        mimeType: 'image/jpeg',
        fileName: `thumbnail-${Date.now()}.jpg`,
      };
    }

    const videoFileName = video.fileName || `reel-${Date.now()}.mp4`;
    const videoContentType = video.mimeType || 'video/mp4';
    const thumbnailFileName = uploadThumbnail.fileName || `thumbnail-${Date.now()}.jpg`;
    const thumbnailContentType = uploadThumbnail.mimeType || 'image/jpeg';
    // Read through RN rather than FileSystem.getInfoAsync, which hits the same
    // Expo Go permission check as uploadAsync (see uploadSmallFileToCdn).
    const thumbnailBlob = await (await fetch(uploadThumbnail.uri)).blob();
    if (!thumbnailBlob.size) {
      throw new Error('The selected thumbnail file is unavailable on this device');
    }
    const presign = await reelsClient.post('/reel/uploads/presign', {
      video: { fileName: videoFileName, contentType: videoContentType, size: video.fileSizeBytes },
      thumbnail: { fileName: thumbnailFileName, contentType: thumbnailContentType, size: thumbnailBlob.size },
    });
    await uploadToCdn(video, presign.data.video, videoContentType, 'video');
    onUploadProgress?.({ loaded: 1, total: 2 });
    await uploadSmallFileToCdn(uploadThumbnail, presign.data.thumbnail, thumbnailContentType, 'thumbnail', thumbnailBlob);
    onUploadProgress?.({ loaded: 2, total: 2 });

    const response = await reelsClient.post('/reel', {
      videoKey: presign.data.video.key,
      thumbnailKey: presign.data.thumbnail?.key || null,
      title: title || null,
      language_id: languageId,
      duration: Math.round(video.durationMs / 1000),
      lines: lines.map(toLinePayload),
    });
    return response.data;
  } catch (error) {
    const message = error.response?.data?.message || error.message || 'Failed to publish reel';
    throw new Error(message);
  }
};

/**
 * Replace all subtitle lines on one of the current user's own reels.
 * @param {number|string} reelId
 * @param {import('../types/createReel').DraftSubtitleLine[]} lines
 * @returns {Promise<import('../types/createReel').CreateReelResponse>}
 */
export const updateReelDialogue = async (reelId, lines) => {
  try {
    const response = await reelsClient.put(`/reel/${reelId}/dialogue`, {
      lines: lines.map(toLinePayload),
    });
    return response.data;
  } catch (error) {
    const message = error.response?.data?.message || error.message || 'Failed to update subtitles';
    throw new Error(message);
  }
};

/**
 * Permanently delete one of the current user's reels.
 * @param {number|string} reelId
 * @returns {Promise<{message: string}>}
 */
export const deleteReel = async (reelId) => {
  try {
    const response = await apiClient.delete(`/reel/${reelId}`);
    return response.data;
  } catch (error) {
    const message = error.response?.data?.message || error.message || 'Failed to delete reel';
    throw new Error(message);
  }
};

/**
 * Report a reel for violating content guidelines.
 * @param {number|string} reelId
 * @param {string} reason - One of REPORT_REASONS in components/ReportBottomSheetModal
 * @returns {Promise<{message: string}>}
 */
export const reportReel = async (reelId, reason) => {
  try {
    const response = await apiClient.post(`/reel/${reelId}/report`, { reason });
    return response.data;
  } catch (error) {
    const message = error.response?.data?.message || error.message || 'Failed to report reel';
    throw new Error(message);
  }
};

/**
 * Toggle the current user's like on a reel. Likes it if not already liked,
 * unlikes it otherwise.
 * @param {number|string} reelId
 * @returns {Promise<{is_liked: boolean, likes_count: number}>}
 */
export const toggleLikeReel = async (reelId) => {
  try {
    const response = await apiClient.post(`/reel/${reelId}/like`);
    return response.data;
  } catch (error) {
    const message = error.response?.data?.message || error.message || 'Failed to like reel';
    throw new Error(message);
  }
};

/**
 * Toggle the current user's save (bookmark) on a reel. Saves it if not
 * already saved, unsaves it otherwise.
 * @param {number|string} reelId
 * @returns {Promise<{is_saved: boolean}>}
 */
export const toggleSaveReel = async (reelId) => {
  try {
    const response = await apiClient.post(`/reel/${reelId}/save`);
    return response.data;
  } catch (error) {
    const message = error.response?.data?.message || error.message || 'Failed to save reel';
    throw new Error(message);
  }
};

/**
 * Record a real watch of a reel - only call this once a reel has actually
 * played for a minimum watch time, not on every fetch/scroll-past.
 * Idempotent per (reel, user): repeat watches just bump the count.
 * @param {number|string} reelId
 * @returns {Promise<{view_count: number}>}
 */
export const recordReelView = async (reelId) => {
  try {
    const response = await apiClient.post(`/reel/${reelId}/view`);
    return response.data;
  } catch (error) {
    const message = error.response?.data?.message || error.message || 'Failed to record reel view';
    throw new Error(message);
  }
};
