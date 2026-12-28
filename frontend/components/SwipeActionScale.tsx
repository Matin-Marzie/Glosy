import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

interface SwipeActionScaleProps {
    translation: SharedValue<number>;
    threshold: number;
    style?: StyleProp<ViewStyle>;
    children?: React.ReactNode;
}

// Grows a swipe action's icon from half to full size as the row is dragged
// toward `threshold` in either direction - shared by every ReanimatedSwipeable row in the app.
export function SwipeActionScale({ translation, threshold, style, children }: SwipeActionScaleProps) {
    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ scale: interpolate(Math.abs(translation.value), [0, threshold], [0.5, 1], Extrapolation.CLAMP) }],
    }));

    return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

interface SwipeActionRevealProps {
    translation: SharedValue<number>;
    // The side the action sits on: 'left' shows on a right swipe and vice versa
    side?: 'left' | 'right';
    children?: React.ReactNode;
}

// Keeps a swipe action invisible until its row has actually moved off it.
// ReanimatedSwipeable (gesture-handler 3) always renders the actions under
// the row - unlike the legacy Swipeable, which parked them off-screen until a
// swipe began - and on Android they can show through a row at rest (e.g.
// red delete panels over the whole list after a refresh or language change).
// flexDirection: 'row' lets the action stretch to the full row height, as it
// did as a direct child of the actions container.
export function SwipeActionReveal({ translation, side = 'left', children }: SwipeActionRevealProps) {
    const animatedStyle = useAnimatedStyle(() => ({
        opacity: (side === 'left' ? translation.value > 0 : translation.value < 0) ? 1 : 0,
    }));

    return <Animated.View style={[{ flexDirection: 'row' }, animatedStyle]}>{children}</Animated.View>;
}
