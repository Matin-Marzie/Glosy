import React, { useRef, useEffect, useState } from 'react';
import {
    Modal,
    View,
    Text,
    Animated,
    Easing,
    Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FontAwesome5 } from '@expo/vector-icons';
import { DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import VocabularyListItem from '@/components/vocabulary/VocabularyListItem.js';
import { useVibration } from '@/hooks/useVibration';
import TouchableOpacity from '@/components/TouchableOpacity';
import { collectSound, loseSound, winSound } from '@/components/games/gameSounds';
import XpBadge from '../../XpBadge';
import { WORDLE_XP } from '../../gameXp';
import { LAST_RESULTS } from '../reward';
import { AFTER_STREAK_DELAY_MS } from '@/components/streak/StreakExtended';
import StreakThenLevelUp from '@/components/level/StreakThenLevelUp';
import { createThemedStyles } from '@/utils/themedStyles';

const COLORS = {
    correct: '#6aaa64',
    lost: '#d9534f',
};

const COIN_COUNT = 6;
const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

const PATHS = [
    { midX: -90, midY:  -30, p1: 0.35 },
    { midX: -45, midY:   35, p1: 0.30 },
    { midX: -10, midY:  -70, p1: 0.45 },
    {  midX: 10, midY:  -70, p1: 0.45 },
    {  midX: 45, midY:   35, p1: 0.30 },
    {  midX: 90, midY:  -30, p1: 0.35 },
];

export default function GameOverModal({
    visible,
    won,
    reward,
    // The last games, this one included, oldest first; true = won
    lastResults,
    secretWordItem,
    guessCount,
    maxAttempts,
    onPlayAgain,
    onClose,
    isRTL = false,
    coinTarget,
    // Set when this game extended the streak: shown after the coins land
    streakExtension = null,
}) {
    const styles = useStyles();
    const vibrate = useVibration();
    // Loaded during the game, so they play without delay
    useEffect(() => {
        winSound.load();
        loseSound.load();
        collectSound.load();
    }, []);
    useEffect(() => {
        if (visible) (won ? winSound : loseSound).play();
        // Once, as the game ends: `won` is set together with `visible`
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);
    const [showStreak, setShowStreak] = useState(false);
    const afterStreakRef = useRef(null);
    const afterStreakTimer = useRef(null);
    useEffect(() => () => clearTimeout(afterStreakTimer.current), []);
    const rtlText = isRTL ? { writingDirection: 'rtl', textAlign: 'center' } : {};

    const badgeScale   = useRef(new Animated.Value(0)).current;
    const badgeOpacity = useRef(new Animated.Value(1)).current;
    const cardScale    = useRef(new Animated.Value(1)).current;
    const overlayOpacity = useRef(new Animated.Value(1)).current;
    const [collecting, setCollecting] = useState(false);

    const badgeRef  = useRef(null);
    const originRef = useRef({ x: screenWidth / 2, y: screenHeight * 0.8 });
    const [coinsPos, setCoinsPos] = useState(originRef.current);

    const onBadgeLayout = () => {
        badgeRef.current?.measureInWindow((x, y, w, h) => {
            const pos = { x: x + w / 2, y: y + h / 2 };
            originRef.current = pos;
            setCoinsPos(pos);
        });
    };

    const coinAnims = useRef(
        Array.from({ length: COIN_COUNT }, () => ({
            translateX: new Animated.Value(0),
            translateY: new Animated.Value(0),
            opacity:    new Animated.Value(0),
        }))
    ).current;

    useEffect(() => {
        if (!visible) return;
        setShowStreak(false);
        setCollecting(false);
        coinAnims.forEach(c => {
            c.translateX.setValue(0);
            c.translateY.setValue(0);
            c.opacity.setValue(0);
        });
        badgeOpacity.setValue(1);
        badgeScale.setValue(0);
        cardScale.setValue(1);
        overlayOpacity.setValue(1);
        Animated.spring(badgeScale, {
            toValue: 1,
            friction: 5,
            tension: 80,
            useNativeDriver: true,
        }).start();
    }, [visible]);

    const handleCollect = () => {
        if (collecting) return;
        setCollecting(true);
        collectSound.play();

        Animated.timing(badgeOpacity, {
            toValue: 0,
            duration: 200,
            useNativeDriver: true,
        }).start();

        const { x: ox, y: oy } = originRef.current;

        // Match WordOfWonders approach: measure true center, then tweak the final landing point.
        const targetX = (coinTarget ? coinTarget.x - ox : screenWidth * 0.5 - ox) - 50;
        const targetY = (coinTarget ? coinTarget.y - oy : -(screenHeight * 0.8)) - 12;

        const DURATION = 950;

        const anims = coinAnims.map((coin, i) => {
            const { midX, midY, p1 } = PATHS[i];
            const t1 = DURATION * p1;
            const t2 = DURATION * (1 - p1);

            return Animated.sequence([
                Animated.delay(i * 55),
                Animated.parallel([
                    Animated.sequence([
                        Animated.timing(coin.translateX, { toValue: midX,   duration: t1, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
                        Animated.timing(coin.translateX, { toValue: targetX, duration: t2, easing: Easing.in(Easing.cubic),  useNativeDriver: true }),
                    ]),
                    Animated.sequence([
                        Animated.timing(coin.translateY, { toValue: midY,   duration: t1, easing: Easing.out(Easing.quad), useNativeDriver: true }),
                        Animated.timing(coin.translateY, { toValue: targetY, duration: t2, easing: Easing.in(Easing.quad),  useNativeDriver: true }),
                    ]),
                    Animated.sequence([
                        Animated.timing(coin.opacity, { toValue: 1, duration: 120,             useNativeDriver: true }),
                        Animated.timing(coin.opacity, { toValue: 1, duration: DURATION - 220,  useNativeDriver: true }),
                        Animated.timing(coin.opacity, { toValue: 0, duration: 100,             useNativeDriver: true }),
                    ]),
                ]),
            ]);
        });

        let finishedCoins = 0;
        const totalCoins = anims.length;

        const closeAfterAllCoins = () => {
            Animated.parallel([
                Animated.sequence([
                    Animated.timing(cardScale, { toValue: 1.08, duration: 120, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
                    Animated.timing(cardScale, { toValue: 0,    duration: 200, easing: Easing.in(Easing.cubic),  useNativeDriver: true }),
                ]),
                Animated.timing(overlayOpacity, { toValue: 0, duration: 320, useNativeDriver: true }),
            ]).start(() => onPlayAgain?.(reward));
        };

        anims.forEach((anim) => {
            anim.start(({ finished }) => {
                if (!finished) return;
                vibrate(20, { type: 'animation', game: 'wordle' });
                finishedCoins += 1;
                if (finishedCoins !== totalCoins) return;
                // The streak celebration comes between the coins and closing
                if (streakExtension) {
                    afterStreakRef.current = closeAfterAllCoins;
                    setShowStreak(true);
                } else {
                    closeAfterAllCoins();
                }
            });
        });
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            hardwareAccelerated={false}
        >
            {/* A Modal is outside the app's own gesture root, which Android needs
                for the word's swipe actions */}
            <GestureHandlerRootView style={{ flex: 1 }}>
                <Animated.View style={[styles.container, { opacity: overlayOpacity }]}>
                    <Animated.View style={[styles.modalContent, { transform: [{ scale: cardScale }] }]}>
                        <View style={styles.header}>
                            {won ? (
                                <Ionicons name="checkmark-circle" size={60} color={COLORS.correct} />
                            ) : (
                                <Ionicons name="close-circle" size={60} color="#c9b458" />
                            )}
                        </View>

                        <Text style={[styles.title, rtlText]}>
                            {won ? '🎉 You Won!' : '😔 Game Over'}
                        </Text>

                        {won ? (
                            <View style={styles.statsContainer}>
                                <Text style={styles.statsLabel}>Guesses used:</Text>
                                <Text style={styles.statsValue}>{guessCount} / {maxAttempts}</Text>
                            </View>
                        ) : (
                            <View style={styles.statsContainer}>
                                <Text style={styles.statsLabel}>The word was:</Text>
                                <Text style={[styles.secretWord, rtlText]}>{secretWordItem?.written_form}</Text>
                            </View>
                        )}

                        {secretWordItem && (
                            <View style={{ width: '100%', marginBottom: 20 }}>
                                <VocabularyListItem item={secretWordItem} />
                            </View>
                        )}

                        <LastResults results={lastResults} />

                        <View style={styles.divider} />

                        {/* Coins and XP, with Collect below */}
                        <View style={styles.reward}>
                            <View style={styles.rewards}>
                                <View ref={badgeRef} onLayout={onBadgeLayout}>
                                    <Animated.View style={[styles.rewardBadge, { transform: [{ scale: badgeScale }], opacity: badgeOpacity }]}>
                                        <FontAwesome5 name="coins" size={22} color="#FFD700" />
                                        <Text style={styles.rewardText}>+{reward}</Text>
                                    </Animated.View>
                                </View>
                                <XpBadge xp={WORDLE_XP} scale={badgeScale} opacity={badgeOpacity} />
                            </View>

                            <TouchableOpacity
                                style={[styles.playAgainButton, collecting && { opacity: 0.6 }]}
                                onPress={handleCollect}
                                disabled={collecting}
                                game="wordle"
                            >
                                <Text style={styles.buttonText}>Collect</Text>
                            </TouchableOpacity>
                        </View>
                    </Animated.View>

                    {/* Coins fly from badge toward coinTarget */}
                    <View style={[styles.coinsOrigin, { left: coinsPos.x, top: coinsPos.y }]} pointerEvents="none">
                        {coinAnims.map((coin, i) => (
                            <Animated.View
                                key={i}
                                style={[styles.flyingCoin, {
                                    opacity: coin.opacity,
                                    transform: [{ translateX: coin.translateX }, { translateY: coin.translateY }],
                                }]}
                            >
                                <FontAwesome5 name="coins" size={18} color="#FFD700" />
                            </Animated.View>
                        ))}
                    </View>

                    <StreakThenLevelUp
                        extension={showStreak ? streakExtension : null}
                        onContinue={() => {
                            setShowStreak(false);
                            // A pause on the finish screen before it closes. Only once, if
                            // CONTINUE was tapped twice: closing pays the reward.
                            clearTimeout(afterStreakTimer.current);
                            afterStreakTimer.current = setTimeout(() => afterStreakRef.current?.(), AFTER_STREAK_DELAY_MS);
                        }}
                        vibrationGame="wordle"
                    />
                </Animated.View>
            </GestureHandlerRootView>
        </Modal>
    );
}

/** A check or a cross for each of the last games, this one last and outlined. */
function LastResults({ results }) {
    const styles = useStyles();
    const wins = results.filter(Boolean).length;
    return (
        <View
            style={styles.lastResults}
            accessible
            accessibilityLabel={`Last ${results.length} games: ${wins} won, ${results.length - wins} lost`}
        >
            <Text style={styles.lastResultsLabel}>Last {LAST_RESULTS} games</Text>
            <View style={styles.lastResultsRow}>
                {Array.from({ length: LAST_RESULTS }, (_, i) => {
                    const isPlayed = i < results.length;
                    return (
                        <View key={i} style={[styles.resultRing, i === results.length - 1 && styles.resultRingCurrent]}>
                            <View style={[styles.result, isPlayed && { backgroundColor: results[i] ? COLORS.correct : COLORS.lost }]}>
                                {isPlayed && <Ionicons name={results[i] ? 'checkmark' : 'close'} size={16} color="#fff" />}
                            </View>
                        </View>
                    );
                })}
            </View>
        </View>
    );
}

const useStyles = createThemedStyles((t) => ({
    lastResults: {
        alignItems: 'center',
        marginBottom: 16,
    },
    lastResultsLabel: {
        fontSize: 14,
        color: t('#666', DARK_COLORS.textSecondary),
        marginBottom: 6,
    },
    lastResultsRow: {
        flexDirection: 'row',
        gap: 4,
    },
    resultRing: {
        padding: 2,
        borderRadius: 16,
        borderWidth: 2,
        borderColor: 'transparent',
    },
    resultRingCurrent: {
        borderColor: t('#333', DARK_COLORS.text),
    },
    result: {
        width: 24,
        height: 24,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: t('#e0e0e0', '#3a3a3c'),
    },
    container: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        backgroundColor: t('#fff', DARK_COLORS.surface),
        borderRadius: 12,
        padding: 24,
        alignItems: 'center',
        width: '85%',
        maxWidth: 400,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
        elevation: 5,
    },
    header: {
        marginBottom: 16,
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        color: t('#333', DARK_COLORS.text),
        marginBottom: 20,
        textAlign: 'center',
    },
    statsContainer: {
        marginBottom: 24,
        alignItems: 'center',
    },
    statsLabel: {
        fontSize: 16,
        color: t('#666', DARK_COLORS.textSecondary),
        marginBottom: 8,
    },
    statsValue: {
        fontSize: 24,
        fontWeight: 'bold',
        color: COLORS.correct,
    },
    secretWord: {
        fontSize: 24,
        fontWeight: 'bold',
        color: t('#333', DARK_COLORS.text),
        letterSpacing: 2,
    },
    divider: {
        width: '100%',
        height: 1,
        backgroundColor: t('#e0e0e0', DARK_COLORS.border),
        marginBottom: 4,
    },
    reward: {
        width: '100%',
        gap: 14,
        paddingTop: 12,
    },
    rewards: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 12,
    },
    rewardBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: t('#FFF8E1', '#332b10'),
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 20,
        borderWidth: 1.5,
        borderColor: '#FFD700',
    },
    rewardText: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#E6A800',
    },
    playAgainButton: {
        backgroundColor: PRIMARY_COLOR,
        borderRadius: 8,
        paddingVertical: 12,
        alignItems: 'center',
    },
    buttonText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#fff',
    },
    coinsOrigin: {
        position: 'absolute',
    },
    flyingCoin: {
        position: 'absolute',
    },
}));
