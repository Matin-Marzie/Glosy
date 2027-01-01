import React, { useCallback, useRef, useState } from 'react';
import { View, StyleSheet, ScrollView, StatusBar, Alert, RefreshControl, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useScrollToTop } from 'expo-router';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import * as ImagePicker from 'expo-image-picker';
import { useProfile } from '@/context/ProfileContext';
import { useProgress } from '@/context/ProgressContext';
import { useUserReels } from '@/context/UserReelsContext';
import { useAuth } from '@/context/AuthContext';
import { useNetwork } from '@/context/NetworkContext';
import { uploadProfilePicture, deleteProfilePicture, getCurrentUser, updateUserProfile as saveUserProfile } from '@/api/user';
import { LANGUAGES_META } from '@/constants/SupportedLanguages';
import { DARK_COLORS } from '@/constants/App';
import { useColorScheme } from '@/components/useColorScheme';
import { getMediaUrl } from '@/utils/mediaUrl';
import { getFinishedLevel, keepHigherLevels } from '@/utils/levelProgress';
import { ProfileHeader } from '@/components/profile/ProfileHeader';
import { ProfilePictureOptionsSheet } from '@/components/profile/ProfilePictureOptionsSheet';
import { ProfileTextSheet } from '@/components/profile/ProfileTextSheet';
import { ProfileStats } from '@/components/profile/ProfileStats';
import { useStreak } from '@/context/StreakContext';
import { ProfileReels } from '@/components/profile/ProfileReels';
import { ProfileAuthButtons } from '@/components/profile/ProfileAuthButtons';

export default function ProfileScreen() {
  const isDark = useColorScheme() === 'dark';
  const { userProfile, setUserProfile, updateUserProfile } = useProfile();
  const { userProgress, setUserProgress } = useProgress();
  const { streak } = useStreak();
  const { userReels, isFetchingUserReels, refreshUserReels } = useUserReels();
  const { isAuthenticated, forceSync } = useAuth();
  const { isOnline } = useNetwork();
  const router = useRouter();
  const [changingPicture, setChangingPicture] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Pressing the Profile tab while already on it
  useScrollToTop(scrollRef);
  const pictureOptionsSheetRef = useRef<BottomSheetModal>(null);

  const bioSheetRef = useRef<BottomSheetModal>(null);
  const linkSheetRef = useRef<BottomSheetModal>(null);

  // Throws when saving fails; the sheet shows the message
  const handleSaveText = useCallback(async (fields: { bio?: string | null; link?: string | null }) => {
    const { data }: any = await saveUserProfile(fields);
    await setUserProfile((prev: typeof userProfile) => ({ ...prev, bio: data.user.bio, link: data.user.link }));
  }, [setUserProfile]);

  const handlePickPicture = useCallback(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Allow access to your photos to change your profile picture.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];

    setChangingPicture(true);
    try {
      const { data } = await uploadProfilePicture({
        uri: asset.uri,
        mimeType: asset.mimeType ?? null,
        fileName: asset.fileName ?? null,
      });
      await setUserProfile((prev: typeof userProfile) => ({ ...prev, ...data.user }));
    } catch (err: any) {
      Alert.alert('Something went wrong', err.message || 'Could not update your profile picture.');
    } finally {
      setChangingPicture(false);
    }
  }, [setUserProfile]);

  const handleRemovePicture = useCallback(async () => {
    setChangingPicture(true);
    try {
      const { data } = await deleteProfilePicture();
      await setUserProfile((prev: typeof userProfile) => ({ ...prev, ...data.user }));
    } catch (err: any) {
      Alert.alert('Something went wrong', err.message || 'Could not remove your profile picture.');
    } finally {
      setChangingPicture(false);
    }
  }, [setUserProfile]);

  const handleChangePicture = useCallback(() => {
    if (!userProfile?.profile_picture) {
      handlePickPicture();
      return;
    }

    pictureOptionsSheetRef.current?.present();
  }, [userProfile?.profile_picture, handlePickPicture]);

  const handleRefresh = useCallback(async () => {
    if (!isAuthenticated || !isOnline) return;

    setRefreshing(true);
    try {
      // Local coins/energy can be ahead of the server, so push them first;
      // if that fails, overwriting userProgress would silently drop them.
      const synced = await forceSync();
      const refreshUser = synced
        ? getCurrentUser().then(async (data: any) => {
            await updateUserProfile(data.user_profile);
            await setUserProgress((prev: any) => ({
              ...data.user_progress,
              languages: keepHigherLevels(prev.languages, data.user_progress.languages),
            }));
          })
        : Promise.resolve();

      // Best-effort: refreshUserReels already swallows its own errors, and a
      // failed /user/me leaves the persisted profile/progress untouched.
      await Promise.allSettled([refreshUser, refreshUserReels()]);
    } finally {
      setRefreshing(false);
    }
  }, [isAuthenticated, isOnline, forceSync, updateUserProfile, setUserProgress, refreshUserReels]);

  const currentLanguage = userProgress?.languages?.find((l) => l.is_current_language) || userProgress?.languages?.[0];
  // Of every language, not only the current one
  const totalXp = (userProgress?.languages ?? []).reduce((sum, l) => sum + (l.experience || 0), 0);
  const languageMeta = Object.values(LANGUAGES_META).find((l) => l.id === Number(currentLanguage?.learning_language?.id));

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.container, isDark && { backgroundColor: DARK_COLORS.background }]}
    >
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <ScrollView
        ref={scrollRef}
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        refreshControl={
          isAuthenticated ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={isDark ? '#fff' : undefined}
            />
          ) : undefined
        }
      >
        <View style={styles.content}>
          {userProfile && (
            <>
              <ProfileHeader
                isDark={isDark}
                firstName={userProfile.first_name}
                username={userProfile.username}
                profilePicture={getMediaUrl(userProfile.profile_picture)}
                onChangePicture={isAuthenticated ? handleChangePicture : undefined}
                changingPicture={changingPicture}
                bio={userProfile.bio}
                link={userProfile.link}
                onEditBio={isAuthenticated ? () => bioSheetRef.current?.present() : undefined}
                onEditLink={isAuthenticated ? () => linkSheetRef.current?.present() : undefined}
              />

              <ProfileStats
                isDark={isDark}
                streak={streak.current}
                flag={languageMeta?.flag}
                level={getFinishedLevel(currentLanguage?.proficiency_level)}
                xp={totalXp}
                coins={userProgress?.coins || 0}
                // Hidden until energy is implemented
                // energy={userProgress?.energy || 0}
              />

              <ProfileReels isDark={isDark} reels={userReels} isLoading={isFetchingUserReels} />
            </>
          )}

          {!isAuthenticated && (
            <ProfileAuthButtons
              isDark={isDark}
              onCreateAccount={() => router.push('/onboarding/register')}
              onLogin={() => router.push('/onboarding/login')}
            />
          )}
        </View>
      </ScrollView>

      <ProfilePictureOptionsSheet
        ref={pictureOptionsSheetRef}
        onChoosePhoto={handlePickPicture}
        onRemovePhoto={handleRemovePicture}
      />

      <ProfileTextSheet
        ref={bioSheetRef}
        field="bio"
        value={userProfile?.bio}
        onSave={(bio) => handleSaveText({ bio })}
      />
      <ProfileTextSheet
        ref={linkSheetRef}
        field="link"
        value={userProfile?.link}
        onSave={(link) => handleSaveText({ link })}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  scrollView: {
    flex: 1,
  },
  content: {
  },
});
