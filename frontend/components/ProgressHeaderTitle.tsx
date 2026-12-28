import React, { useCallback, useRef } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useProgress } from '@/context/ProgressContext';
import { STREAK_REVIEW_WORDS } from '@/constants/App';
import { useStreak } from '@/context/StreakContext';
import { LANGUAGES_META } from '@/constants/SupportedLanguages';
import { formatCompactNumber } from '@/utils/formatCompactNumber';
import { getFinishedLevel } from '@/utils/levelProgress';
import TouchableOpacity from '@/components/TouchableOpacity';
import LanguageSwitchSheet from '@/components/LanguageSwitchSheet';
import CoinsSheet from '@/components/CoinsSheet';
import StreakActivitySheet from '@/components/streak/StreakActivitySheet';

type Props = {
  /** Whether tapping the coins opens the sheet to earn more. */
  opensCoins?: boolean;
};

export default function ProgressHeaderTitle({ opensCoins = false }: Props) {
  const { userProgress } = useProgress();
  const { streak } = useStreak();
  const languageSwitchRef = useRef<BottomSheetModal>(null);
  const activityRef = useRef<BottomSheetModal>(null);
  const coinsRef = useRef<BottomSheetModal>(null);

  // Find the current language object
  const currentLang = userProgress?.languages?.find(l => l.is_current_language);

  // Find the LANGUAGES_META entry by ID
  const languageMeta = Object.values(LANGUAGES_META).find(l => l.id === Number(currentLang?.learning_language.id));

  const flag = languageMeta?.flag;

  const handleOpenLanguageSwitch = useCallback(() => {
    languageSwitchRef.current?.present();
  }, []);

  return (
    <View style={styles.container}>
      {/* Language Flag + Proficiency Level - opens the language switch sheet */}
      <TouchableOpacity style={styles.item} onPress={handleOpenLanguageSwitch}>
        <Text style={styles.flag}>{flag || '🏳️'}</Text>
        <Text style={styles.text}>{getFinishedLevel(currentLang?.proficiency_level)}</Text>
      </TouchableOpacity>

      {/* Daily streak - faded until a game is finished today; opens the activity heatmap */}
      <TouchableOpacity
        style={[styles.item, !streak.extendedToday && styles.pending]}
        onPress={() => activityRef.current?.present()}
        accessibilityRole="button"
        accessibilityLabel={`${streak.current} day streak${streak.extendedToday ? '' : `, finish a game or review ${STREAK_REVIEW_WORDS} words today to extend it`}. Shows your activity`}
      >
        <Text style={styles.icon}>🔥</Text>
        <Text style={styles.text}>{streak.current}</Text>
      </TouchableOpacity>

      {/* Coins - on Home, opens the sheet to earn more */}
      <TouchableOpacity
        style={styles.item}
        onPress={() => coinsRef.current?.present()}
        disabled={!opensCoins}
        accessibilityRole={opensCoins ? 'button' : 'text'}
        accessibilityLabel={`${userProgress?.coins || 0} coins${opensCoins ? '. Get more coins' : ''}`}
      >
        <Text style={styles.icon}>🪙</Text>
        <Text style={styles.text}>{formatCompactNumber(userProgress?.coins || 0)}</Text>
      </TouchableOpacity>

      {/* Energy */}
      <View style={styles.item}>
        <Text style={styles.icon}>⚡</Text>
        <Text style={styles.text}>{userProgress?.energy || 0}</Text>
      </View>

      <LanguageSwitchSheet ref={languageSwitchRef} />
      <StreakActivitySheet ref={activityRef} />
      {opensCoins && <CoinsSheet ref={coinsRef} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pending: {
    opacity: 0.55,
  },
  flag: {
    fontSize: 20,
  },
  icon: {
    fontSize: 16,
  },
  text: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
});
