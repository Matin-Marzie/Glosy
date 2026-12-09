import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ScrollView, Alert, Image, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { useVideoPlayer } from 'expo-video';
import * as ImagePicker from 'expo-image-picker';
import { Picker } from '@react-native-picker/picker';
import { FontAwesome } from '@expo/vector-icons';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import { LANGUAGES_META } from '@/constants/SupportedLanguages';
import { useCreateReelWizard } from '@/context/CreateReelWizardContext';
import { useProgress } from '@/context/ProgressContext';
import { SubtitleVideoPreview } from '@/components/create/sync-subtitles/SubtitleVideoPreview';

const LANGUAGE_OPTIONS = Object.values(LANGUAGES_META);

export default function CreateDetailsScreen() {
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const navigation = useNavigation();
  const {
    videoAsset,
    thumbnailAsset,
    setThumbnailAsset,
    languageId,
    setLanguageId,
    title,
    setTitle,
    reset,
  } = useCreateReelWizard();
  const { userProgress } = useProgress();

  const player = useVideoPlayer(videoAsset?.uri ?? null, (p) => {
    p.loop = false;
  });

  const handlePickThumbnail = useCallback(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Allow access to your photos to choose a thumbnail.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [9, 16],
      quality: 0.8,
    });

    if (result.canceled || !result.assets?.length) {
      return;
    }

    const asset = result.assets[0];
    setThumbnailAsset({
      uri: asset.uri,
      mimeType: asset.mimeType ?? null,
      fileName: asset.fileName ?? null,
    });
  }, [setThumbnailAsset]);

  const handleRemoveThumbnail = useCallback(() => {
    setThumbnailAsset(null);
  }, [setThumbnailAsset]);

  useEffect(() => {
    if (!videoAsset) {
      router.replace('/(tabs)/create');
      return;
    }
    if (languageId === null) {
      const current = userProgress?.languages?.find((l) => l.is_current_language) || userProgress?.languages?.[0];
      // learning_language.id comes back from the backend as a string
      // (Postgres bigint column), but LANGUAGES_META's ids are numbers -
      // without coercing, selectedValue would never strictly match a
      // Picker.Item's value and the picker silently falls back to its first
      // item (English) regardless of the user's actual language.
      setLanguageId(Number(current?.learning_language?.id ?? LANGUAGE_OPTIONS[0].id));
    }
  }, [videoAsset, languageId, userProgress, router, setLanguageId]);

  const handleContinue = useCallback(() => {
    player.pause();
    router.push('/(tabs)/create/sync-subtitles');
  }, [router, player]);

  const [preventLeave, setPreventLeave] = useState(true);
  // Set when the user confirms Discard. The draft is deleted once this
  // screen unmounts - after the back animation - rather than on the tap,
  // which would blank the screen mid-transition and fire the no-video
  // redirect above.
  const discarded = useRef(false);
  useEffect(() => () => {
    if (discarded.current) reset();
  }, [reset]);

  usePreventRemove(preventLeave, ({ repeat }) => {
    // Save Draft leaves without deleting anything - the draft is already
    // saved as it's edited, and /create offers to continue it
    Alert.alert('Leave this reel?', 'Save it as a draft to continue later, or discard it with its subtitles and translations.', [
      { text: 'Keep Editing', style: 'cancel' },
      {
        text: 'Save Draft',
        onPress: () => {
          setPreventLeave(false);
          repeat();
        },
      },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          discarded.current = true;
          setPreventLeave(false);
          repeat();
        },
      },
    ]);
  });

  if (!videoAsset) return null;

  return (
    <SafeAreaView
      edges={['bottom']}
      style={[styles.container, isDark && { backgroundColor: DARK_COLORS.background }]}
    >
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        <SubtitleVideoPreview player={player} />

        <View style={styles.content}>
          <View style={styles.fieldsGroup}>
            <TextInput
              style={[styles.input, isDark && styles.inputDark]}
              value={title}
              onChangeText={setTitle}
              placeholder="Title"
              placeholderTextColor={isDark ? DARK_COLORS.textMuted : '#999'}
              maxLength={100}
            />

            {/* Each title is grouped with its field, so fieldsGroup's gap
                only separates the sections, not a title from its field */}
            <View>
              <Text style={[styles.label, isDark && { color: DARK_COLORS.textSecondary }]}>Thumbnail (optional)</Text>
              {/* The whole full-width card opens the picker; with a thumbnail
                  chosen, "Remove" is its own tap target inside it */}
              <Pressable
                style={[styles.coverButton, isDark && { backgroundColor: DARK_COLORS.surface, borderColor: DARK_COLORS.border }]}
                onPress={handlePickThumbnail}
              >
                <View style={[styles.coverPreview, isDark && { backgroundColor: DARK_COLORS.background, borderColor: DARK_COLORS.border }]}>
                  {thumbnailAsset ? (
                    <Image source={{ uri: thumbnailAsset.uri }} style={styles.coverImage} />
                  ) : (
                    <FontAwesome name="image" size={22} color={isDark ? DARK_COLORS.textSecondary : '#999'} />
                  )}
                </View>
                <View style={styles.coverInfo}>
                  {thumbnailAsset ? (
                    <Pressable onPress={handleRemoveThumbnail} hitSlop={8}>
                      <Text style={styles.coverActionText}>Remove</Text>
                    </Pressable>
                  ) : (
                    <Text style={styles.coverActionText}>Choose thumbnail from library</Text>
                  )}
                  <Text style={[styles.coverInfoText, isDark && { color: DARK_COLORS.textSecondary }]}>
                    {thumbnailAsset
                      ? "This image will be your reel's thumbnail. Tap to change it."
                      : "We'll grab a frame from your video if you skip this."}
                  </Text>
                </View>
              </Pressable>
            </View>

            <View>
              <Text style={[styles.label, isDark && { color: DARK_COLORS.textSecondary }]}>Reel / Subtitle language</Text>
              <View style={[styles.pickerContainer, isDark && { backgroundColor: DARK_COLORS.surface, borderColor: DARK_COLORS.border }]}>
                <Picker
                  selectedValue={languageId}
                  onValueChange={(value) => setLanguageId(Number(value))}
                  style={[styles.picker, Platform.OS === 'ios' && styles.pickerIOS, isDark && { color: DARK_COLORS.text }]}
                  itemStyle={[styles.pickerItem, Platform.OS === 'ios' && styles.pickerItemIOS, isDark && { color: DARK_COLORS.text }]}
                  dropdownIconColor={isDark ? DARK_COLORS.text : '#333'}
                  mode="dropdown"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <Picker.Item
                      key={lang.id}
                      label={`${lang.flag} ${lang.name}`}
                      value={lang.id}
                      color={Platform.OS === 'android' ? (isDark ? DARK_COLORS.text : '#333') : undefined}
                      style={
                        Platform.OS === 'android'
                          ? { backgroundColor: isDark ? DARK_COLORS.surface : '#fff' }
                          : undefined
                      }
                    />
                  ))}
                </Picker>
              </View>
            </View>
          </View>

          <Pressable style={styles.continueButton} onPress={handleContinue}>
            <Text style={styles.continueButtonText}>Continue</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  scrollView: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  content: { flex: 1, paddingHorizontal: 20, paddingVertical: 16, justifyContent: 'space-between' },
  fieldsGroup: { gap: 12},
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
  },
  inputDark: {
    borderColor: DARK_COLORS.border,
    color: DARK_COLORS.text,
    backgroundColor: DARK_COLORS.surface,
  },
  coverButton: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ddd',
    backgroundColor: '#fff',
  },
  coverPreview: {
    width: 64,
    aspectRatio: 9 / 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    backgroundColor: '#f5f5f5',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverInfo: {
    flex: 1,
    gap: 4,
  },
  coverInfoText: {
    fontSize: 13,
    color: '#666',
  },
  coverActionText: {
    fontSize: 15,
    fontWeight: '600',
    color: PRIMARY_COLOR,
  },
  label: { fontSize: 14, color: '#666', marginTop: 8, marginBottom: 4 },
  pickerContainer: {
    backgroundColor: '#fff',
    overflow: 'hidden',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  picker: { color: '#333' },
  pickerIOS: { height: 120 },
  pickerItem: { color: '#333' },
  pickerItemIOS: { height: 120, fontSize: 15 },

  continueButton: {
    backgroundColor: PRIMARY_COLOR,
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  continueButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
});
