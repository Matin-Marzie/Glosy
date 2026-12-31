import React, { forwardRef, useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, BackHandler, ActivityIndicator } from 'react-native';
import {
  BottomSheetBackdrop,
  BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetTextInput,
  BottomSheetView,
  useBottomSheetModal,
} from '@gorhom/bottom-sheet';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import TouchableOpacity from '@/components/TouchableOpacity';

// maxLength: same limits as the backend's UserProfileSchema
const FIELDS = {
  bio: { title: 'Bio', placeholder: 'Write something about yourself', maxLength: 150 },
  link: { title: 'Link', placeholder: 'example.com', maxLength: 200 },
};

interface ProfileTextFormProps {
  field: keyof typeof FIELDS;
  value?: string | null;
  // Gets null when the text was cleared. Throws when saving failed.
  onSave: (value: string | null) => Promise<void>;
}

// People type "example.com"; the backend only takes full http(s) addresses
const toWebAddress = (text: string) => (/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`);

// Mounted each time the sheet opens, so it always starts from the saved value
function ProfileTextForm({ field, value, onSave }: ProfileTextFormProps) {
  const isDark = useColorScheme() === 'dark';
  const { dismiss } = useBottomSheetModal();
  const { title, placeholder, maxLength } = FIELDS[field];
  const [text, setText] = useState(value ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss();
      return true;
    });
    return () => sub.remove();
  }, [dismiss]);

  const handleSave = async () => {
    const trimmed = text.trim();
    const newValue = trimmed && field === 'link' ? toWebAddress(trimmed) : trimmed;

    setError('');
    setSaving(true);
    try {
      await onSave(newValue || null);
      dismiss();
    } catch (err: any) {
      setError(err.message || 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView edges={['bottom']}>
      <View style={styles.titleRow}>
        <Text style={[styles.title, isDark && { color: DARK_COLORS.textSecondary }]}>{title}</Text>
        {field === 'bio' && (
          <Text style={[styles.counter, isDark && { color: DARK_COLORS.textSecondary }]}>
            {text.length}/{maxLength}
          </Text>
        )}
      </View>

      <BottomSheetTextInput
        style={[
          styles.input,
          field === 'bio' && styles.multilineInput,
          isDark && { backgroundColor: DARK_COLORS.background, borderColor: DARK_COLORS.border, color: DARK_COLORS.text },
        ]}
        defaultValue={text}
        onChangeText={(newText) => { setText(newText); if (error) setError(''); }}
        placeholder={placeholder}
        placeholderTextColor={isDark ? DARK_COLORS.textMuted : '#999'}
        maxLength={maxLength}
        multiline={field === 'bio'}
        keyboardType={field === 'link' ? 'url' : 'default'}
        autoCapitalize={field === 'link' ? 'none' : 'sentences'}
        autoCorrect={field !== 'link'}
        editable={!saving}
      />

      {!!error && <Text style={styles.error}>{error}</Text>}

      <TouchableOpacity style={[styles.saveButton, saving && { opacity: 0.6 }]} onPress={handleSave} disabled={saving}>
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Save</Text>}
      </TouchableOpacity>
    </SafeAreaView>
  );
}

// Bottom sheet for writing the bio or the link of the user's own profile.
// Saving it empty removes it.
export const ProfileTextSheet = forwardRef<BottomSheetModal, ProfileTextFormProps>((props, ref) => {
  const isDark = useColorScheme() === 'dark';

  const renderBackdrop = useCallback(
    (backdropProps: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...backdropProps} disappearsOnIndex={-1} appearsOnIndex={0} pressBehavior="close" opacity={0.5} />
    ),
    [],
  );

  return (
    <BottomSheetModal
      ref={ref}
      enablePanDownToClose
      // Moves the sheet up by the keyboard's height. Don't set
      // android_keyboardInputMode="adjustResize" here: the app is edge-to-edge,
      // so Android doesn't shrink the window and the sheet would stay covered.
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      backdropComponent={renderBackdrop}
      backgroundStyle={isDark ? { backgroundColor: DARK_COLORS.surface } : undefined}
      handleIndicatorStyle={isDark ? { backgroundColor: DARK_COLORS.border } : undefined}
    >
      <BottomSheetView style={styles.contentContainer}>
        <ProfileTextForm {...props} />
      </BottomSheetView>
    </BottomSheetModal>
  );
});

ProfileTextSheet.displayName = 'ProfileTextSheet';

const styles = StyleSheet.create({
  contentContainer: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 4,
    paddingBottom: 8,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    color: '#999',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  counter: {
    fontSize: 13,
    color: '#999',
  },
  input: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
    color: '#333',
  },
  multilineInput: {
    minHeight: 96,
    maxHeight: 140,
    textAlignVertical: 'top',
  },
  error: {
    color: '#ff3b30',
    fontSize: 13,
    marginTop: 8,
  },
  saveButton: {
    marginTop: 14,
    paddingVertical: 14,
    borderRadius: 25,
    backgroundColor: PRIMARY_COLOR,
    alignItems: 'center',
  },
  saveText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
