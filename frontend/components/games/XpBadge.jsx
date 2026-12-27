import React from 'react';
import { Animated, Text } from 'react-native';
import { PRIMARY_COLOR } from '@/constants/App';
import { createThemedStyles } from '@/utils/themedStyles';

/** "⭐ +3 XP" for a game's finish screen, next to its coins and animated with them. */
export default function XpBadge({ xp, scale, opacity }) {
    const styles = useStyles();
    return (
        <Animated.View style={[styles.badge, { transform: [{ scale }], opacity }]}>
            <Text style={styles.star}>⭐</Text>
            <Text style={styles.text}>+{xp} XP</Text>
        </Animated.View>
    );
}

// Same shape as the finish screens' coin badge
const useStyles = createThemedStyles((t) => ({
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: t('#E6F4F5', '#12292b'),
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
        color: t(PRIMARY_COLOR, '#4fc3cc'),
    },
}));
