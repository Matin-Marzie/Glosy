import React from 'react';
import { View, Text, StyleSheet, Image, Pressable, ActivityIndicator } from 'react-native';
import { Link } from 'expo-router';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import { openInAppBrowser } from '@/utils/openInAppBrowser';

interface ProfileHeaderProps {
  isDark: boolean;
  firstName?: string;
  username?: string;
  profilePicture?: string;
  onChangePicture?: () => void;
  changingPicture?: boolean;
  bio?: string | null;
  link?: string | null;
  // Only passed on the user's own profile: "+ Add Bio" and "+ Link" show while
  // they are empty, and tapping the bio or the link's pencil edits them after
  onEditBio?: () => void;
  onEditLink?: () => void;
  // Hides the hamburger -> /settings link, for viewing another user's profile
  showSettingsLink?: boolean;
}

export function ProfileHeader({
  isDark,
  firstName,
  username,
  profilePicture,
  onChangePicture,
  changingPicture,
  bio,
  link,
  onEditBio,
  onEditLink,
  showSettingsLink = true,
}: ProfileHeaderProps) {
  const initial = (firstName || username || '?').charAt(0).toUpperCase();

  const renderAddButton = (label: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.addButton,
        isDark && { backgroundColor: DARK_COLORS.surface },
        { opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Text style={styles.addButtonText}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={styles.container}>
      <View style={styles.userSection}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
          <View style={styles.avatarWrapper}>
            <View style={styles.avatarRing}>
              {profilePicture ? (
                <Image source={{ uri: profilePicture }} style={styles.avatarImage} />
              ) : (
                <View style={styles.avatarInitial}>
                  <Text style={styles.avatarInitialText}>{initial}</Text>
                </View>
              )}
            </View>

            {onChangePicture && (
              <Pressable
                onPress={onChangePicture}
                disabled={changingPicture}
                hitSlop={8}
                style={({ pressed }) => [
                  styles.avatarBadge,
                  isDark && { borderColor: DARK_COLORS.background },
                  { opacity: pressed ? 0.7 : 1 },
                ]}
              >
                {changingPicture ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <FontAwesome name={profilePicture ? 'pencil' : 'plus'} size={13} color="#fff" />
                )}
              </Pressable>
            )}
          </View>
          <View style={styles.userInfo}>
            <Text style={[styles.userName, isDark && { color: DARK_COLORS.text }]}>
              {firstName || username}
            </Text>
            <Text style={[styles.userHandle, isDark && { color: DARK_COLORS.textSecondary }]}>
              @{username}
            </Text>
          </View>
        </View>

        {showSettingsLink && (
          <Link href="/settings" asChild style={{padding: 10, justifyContent: 'start', alignSelf: 'flex-start' }}>
            <Pressable hitSlop={12}>
              {({ pressed }) => (
                <FontAwesome
                  name="bars"
                  size={25}
                  color={isDark ? DARK_COLORS.text : '#333'}
                  style={{ opacity: pressed ? 0.5 : 1 }}
                />
              )}
            </Pressable>
          </Link>
        )}
      </View>

      {!!bio && (
        <Pressable onPress={onEditBio} disabled={!onEditBio}>
          <Text style={[styles.bio, isDark && { color: DARK_COLORS.text }]}>{bio}</Text>
        </Pressable>
      )}

      {!!link && (
        <View style={styles.linkRow}>
          <Pressable
            onPress={() => openInAppBrowser(link)}
            accessibilityRole="link"
            hitSlop={6}
            style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}
          >
            <FontAwesome name="link" size={14} color={PRIMARY_COLOR} />
            <Text style={styles.linkText} numberOfLines={1}>
              {link.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')}
            </Text>
          </Pressable>
          {onEditLink && (
            <Pressable onPress={onEditLink} accessibilityLabel="Edit link" hitSlop={10}>
              <FontAwesome name="pencil" size={14} color={isDark ? DARK_COLORS.textSecondary : '#999'} />
            </Pressable>
          )}
        </View>
      )}

      {((!bio && onEditBio) || (!link && onEditLink)) && (
        <View style={styles.addButtons}>
          {!bio && onEditBio && renderAddButton('+ Add Bio', onEditBio)}
          {!link && onEditLink && renderAddButton('+ Link', onEditLink)}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 12,
    marginBottom: 4,
    gap: 10,
  },
  userSection: {
    flexDirection: 'row',
  },
  bio: {
    fontSize: 15,
    lineHeight: 21,
    color: '#333',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '600',
    color: PRIMARY_COLOR,
    flexShrink: 1,
  },
  addButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  addButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#f2f2f2',
  },
  addButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: PRIMARY_COLOR,
  },
  avatarWrapper: {
    width: 84,
    height: 84,
  },
  avatarRing: {
    width: 84,
    height: 84,
    borderRadius: 42,
    padding: 3,
    borderWidth: 2,
    borderColor: PRIMARY_COLOR,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: PRIMARY_COLOR,
    borderWidth: 2,
    borderColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImage: {
    width: 76,
    height: 76,
    borderRadius: 38,
  },
  avatarInitial: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: PRIMARY_COLOR,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitialText: {
    fontSize: 32,
    fontWeight: '700',
    color: '#fff',
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 22,
    fontWeight: '700',
    color: '#333',
    marginBottom: 2,
  },
  userHandle: {
    fontSize: 14,
    color: '#999',
  },
});
