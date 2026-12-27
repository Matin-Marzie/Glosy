import React from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import { PRIMARY_COLOR } from '@/constants/App';

/** "⭐ +3 XP" for a game's finish screen, next to its coins and animated with them. */
export default function XpBadge({ xp, scale, opacity }) {
    return (
        <Animated.View style={[styles.badge, { transform: [{ scale }], opacity }]}>
            <Text style={styles.star}>⭐</Text>
            <Text style={styles.text}>+{xp} XP</Text>
        </Animated.View>
    );
}

// Same shape as the finish screens' coin badge
const styles = StyleSheet.create({
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#E6F4F5',
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 20,
        borderWidth: 1.5,
        borderColor: PRIMARY_COLOR,
    },
    star: {
        fontSize: 18,
    },
    text: {
        fontSize: 20,
        fontWeight: 'bold',
        color: PRIMARY_COLOR,
    },
});
