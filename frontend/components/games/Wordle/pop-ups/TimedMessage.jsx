import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { createThemedStyles } from '@/utils/themedStyles';

const SHOW_MS = 3000;

/**
 * A message over the game that closes by itself after 3 seconds. The bar at
 * its bottom shows the time left. The game stays usable meanwhile; a touch
 * anywhere closes it sooner (see onTouchStart in Wordle.jsx). Runs once, when
 * mounted: give it a new `key` to start again.
 */
export default function TimedMessage({ text, onClose }) {
    const styles = useStyles();
    const appear = useRef(new Animated.Value(0)).current;
    const timeLeft = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        Animated.timing(appear, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
        Animated.timing(timeLeft, { toValue: 0, duration: SHOW_MS, easing: Easing.linear, useNativeDriver: true }).start();
        const timer = setTimeout(onClose, SHOW_MS);
        return () => clearTimeout(timer);
        // Once: onClose may be a new function each render
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const translateY = appear.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] });

    return (
        <Animated.View style={[styles.container, { opacity: appear, transform: [{ translateY }] }]} pointerEvents="box-none">
            <View style={styles.message}>
                <View style={styles.content} accessibilityRole="alert" accessibilityLiveRegion="polite">
                    <FontAwesome5 name="exclamation-circle" size={18} color="#fff" />
                    <Text style={styles.text}>{text}</Text>
                </View>
                <Animated.View style={[styles.timeLeft, { transform: [{ scaleX: timeLeft }] }]} />
            </View>
        </Animated.View>
    );
}

const useStyles = createThemedStyles((t) => ({
    container: {
        position: 'absolute',
        top: 60,
        left: 20,
        right: 20,
        alignItems: 'center',
        zIndex: 10,
        elevation: 10,
    },
    message: {
        backgroundColor: t('#333', '#444'),
        borderRadius: 10,
        overflow: 'hidden',
    },
    content: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 18,
        paddingVertical: 14,
    },
    text: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
        flexShrink: 1,
    },
    timeLeft: {
        height: 4,
        backgroundColor: '#c9b458',
        transformOrigin: 'left',
    },
}));
