import React, { forwardRef, useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, AccessibilityInfo, ActivityIndicator, BackHandler, type LayoutRectangle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { BottomSheetModal, BottomSheetView, BottomSheetBackdrop } from '@gorhom/bottom-sheet';
import type { BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import TouchableOpacity from '@/components/TouchableOpacity';
import { useColorScheme } from '@/components/useColorScheme';
import CoinFlight, { COIN_LANDINGS_MS } from '@/components/CoinFlight';
import { REWARDED_COINS_AD_UNIT_ID } from '@/config/ads.config';
import { AD_COIN_REWARD, DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import { useProgress } from '@/context/ProgressContext';
import { useRewardedAd } from '@/hooks/useRewardedAd';
import { useVibration } from '@/hooks/useVibration';

/** The user's coins, and an ad to watch for more. Opened from the 🪙 in the home header. */
const CoinsSheet = forwardRef<BottomSheetModal>((_props, ref) => {
  const isDark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();

  const renderBackdrop = useCallback((props: BottomSheetBackdropProps) => (
    <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} pressBehavior="close" opacity={0.5} />
  ), []);

  // Close on the Android hardware/gesture back button instead of navigating
  // away while the sheet is open, like the app's other sheets
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    if (!isOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (ref && 'current' in ref) ref.current?.dismiss();
      return true;
    });
    return () => sub.remove();
  }, [isOpen, ref]);

  return (
    <BottomSheetModal
      ref={ref}
      onChange={(index) => setIsOpen(index >= 0)}
      onDismiss={() => setIsOpen(false)}
      enableDynamicSizing
      enablePanDownToClose
      topInset={insets.top}
      backdropComponent={renderBackdrop}
      backgroundStyle={isDark ? { backgroundColor: DARK_COLORS.surface } : undefined}
      handleIndicatorStyle={isDark ? { backgroundColor: DARK_COLORS.border } : undefined}
    >
      <BottomSheetView style={{ paddingBottom: Math.max(28, insets.bottom + 12) }}>
        {/* Mounted while the sheet is open, so an ad loads only then */}
        <CoinsContent isDark={isDark} />
      </BottomSheetView>
    </BottomSheetModal>
  );
});

function CoinsContent({ isDark }: { isDark: boolean }) {
  const { userProgress, setUserProgress } = useProgress();
  const vibrate = useVibration();
  const reducedMotion = useReducedMotion();
  const [rewards, setRewards] = useState(0);
  // Coins already added but still flying: the number shown goes up as they land
  const [flying, setFlying] = useState(0);

  // Where the coins fly from and to
  const [row, setRow] = useState<LayoutRectangle | null>(null);
  const [coin, setCoin] = useState<LayoutRectangle | null>(null);
  const [button, setButton] = useState<LayoutRectangle | null>(null);

  const ad = useRewardedAd(REWARDED_COINS_AD_UNIT_ID, () => {
    setUserProgress((prev: any) => ({ ...prev, coins: (prev.coins || 0) + AD_COIN_REWARD }));
    AccessibilityInfo.announceForAccessibility(`You earned ${AD_COIN_REWARD} coins`);
    if (reducedMotion) return;
    setFlying(AD_COIN_REWARD);
    setRewards((count) => count + 1);
  });

  // The 🪙 bumps as each coin lands on it
  const bump = useSharedValue(1);
  const bumpStyle = useAnimatedStyle(() => ({ transform: [{ scale: bump.get() }] }));

  useEffect(() => {
    if (rewards === 0) return;
    const timers = COIN_LANDINGS_MS.map((landsAt, i) => setTimeout(() => {
      const landed = (i + 1) / COIN_LANDINGS_MS.length;
      setFlying(AD_COIN_REWARD - Math.round(AD_COIN_REWARD * landed));
      bump.set(withSequence(withTiming(1.2, { duration: 50 }), withTiming(1, { duration: 150 })));
      if (i === 0) vibrate(30, { type: 'animation' });
    }, landsAt));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rewards]);

  const adOff = ad.status === 'off';
  const adDisabled = adOff || ad.status === 'loading';

  const textColor = isDark ? DARK_COLORS.text : '#222';
  const secondaryColor = isDark ? DARK_COLORS.textSecondary : '#777';

  return (
    <View style={styles.container}>
      <View style={styles.balanceRow} onLayout={(event) => setRow(event.nativeEvent.layout)}>
        <Animated.View style={bumpStyle} onLayout={(event) => setCoin(event.nativeEvent.layout)}>
          <Text style={styles.coin}>🪙</Text>
        </Animated.View>
        <Text style={[styles.balance, { color: textColor }]}>{((userProgress?.coins || 0) - flying).toLocaleString('en-US')}</Text>
        <Text style={[styles.balanceLabel, { color: textColor }]}>coins</Text>
      </View>

      {ad.status !== 'unsupported' && (
        <TouchableOpacity
          onLayout={(event: { nativeEvent: { layout: LayoutRectangle } }) => setButton(event.nativeEvent.layout)}
          style={[styles.button, ad.status === 'loading' && styles.buttonLoading, adOff && { backgroundColor: isDark ? DARK_COLORS.border : '#e0e0e0' }]}
          onPress={ad.press}
          disabled={adDisabled}
          accessibilityRole="button"
          accessibilityState={{ disabled: adDisabled, busy: ad.status === 'loading' }}
          accessibilityLabel={ad.status === 'unavailable' ? 'Try loading an ad again' : `Watch an ad for ${AD_COIN_REWARD} coins`}
        >
          {ad.status === 'loading' ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Ionicons name={ad.status === 'unavailable' ? 'refresh' : 'play-circle'} size={22} color={adOff ? secondaryColor : '#fff'} />
          )}
          <Text style={[styles.buttonText, adOff && { color: secondaryColor }]}>
            {ad.status === 'unavailable' ? 'Try again' : `Watch an ad  +${AD_COIN_REWARD} 🪙`}
          </Text>
        </TouchableOpacity>
      )}
      {(adOff || ad.status === 'unavailable') && (
        <Text style={[styles.note, { color: secondaryColor }]}>{adOff ? 'Coming soon' : 'No ad available right now'}</Text>
      )}

      {/* A new one for each reward */}
      {rewards > 0 && row && coin && button && (
        <CoinFlight
          key={rewards}
          from={{ x: button.x + button.width / 2, y: button.y }}
          to={{ x: row.x + coin.x + coin.width / 2, y: row.y + coin.y + coin.height / 2 }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingTop: 8,
    alignItems: 'center',
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    marginBottom: 20,
  },
  coin: {
    fontSize: 30,
  },
  balance: {
    fontSize: 34,
    fontWeight: '800',
  },
  balanceLabel: {
    fontSize: 17,
    fontWeight: '600',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'stretch',
    minHeight: 50,
    borderRadius: 12,
    backgroundColor: PRIMARY_COLOR,
  },
  buttonLoading: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  note: {
    fontSize: 13,
    marginTop: 8,
  },
});

export default CoinsSheet;
