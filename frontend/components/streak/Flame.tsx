import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';

export const FLAME_OUTER = '#FF5A1F';
export const FLAME_MIDDLE = '#FF9E1B';
export const FLAME_INNER = '#FFE066';

/**
 * The streak's animated fire, drawn in code: three teardrops (squares with
 * one sharp corner, turned to point up), each flickering at its own pace.
 * `size` is the outer teardrop's side; the whole flame takes about
 * 1.5 × size wide and 1.6 × size tall. Used in the streak celebration
 * (StreakExtended).
 */
export default function Flame({ size }: { size: number }) {
  const outer = useFlicker(320);
  const middle = useFlicker(240);
  const inner = useFlicker(180);
  return (
    <View style={{ width: size * 1.5, height: size * 1.6, alignItems: 'center', justifyContent: 'flex-end' }}>
      <FlameLayer size={size} color={FLAME_OUTER} flicker={outer} amount={0.07} bottom={0} />
      <FlameLayer size={size * 0.7} color={FLAME_MIDDLE} flicker={middle} amount={0.09} bottom={size * 0.04} />
      <FlameLayer size={size * 0.42} color={FLAME_INNER} flicker={inner} amount={0.12} bottom={size * 0.08} />
    </View>
  );
}

function useFlicker(duration: number) {
  const value = useSharedValue(0);
  useEffect(() => {
    value.value = withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [duration, value]);
  return value;
}

function FlameLayer({ size, color, flicker, amount, bottom }: { size: number; color: string; flicker: SharedValue<number>; amount: number; bottom: number }) {
  const style = useAnimatedStyle(() => ({
    transform: [
      { scaleY: 1 + amount * flicker.value },
      { scaleX: 1 - amount * 0.6 * flicker.value },
    ],
  }));
  return (
    <Animated.View style={[{ position: 'absolute', bottom, transformOrigin: 'bottom' }, style]}>
      <View
        style={{
          width: size,
          height: size,
          marginBottom: size * 0.1,
          backgroundColor: color,
          borderRadius: size / 2,
          borderTopLeftRadius: 0,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </Animated.View>
  );
}

