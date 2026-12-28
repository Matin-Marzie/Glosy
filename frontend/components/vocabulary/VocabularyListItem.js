import { useVocabularyContext } from '@/context/VocabularyContext';
import { useNetwork } from '@/context/NetworkContext';
import { useProgress } from '@/context/ProgressContext';
import React, { useState, useCallback, useMemo, useRef, memo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Dimensions } from 'react-native';
import { openInAppBrowser } from '@/utils/openInAppBrowser';
import { wiktionaryUrl } from '@/utils/wiktionary';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { SwipeActionReveal, SwipeActionScale } from '@/components/SwipeActionScale';
import { Ionicons } from '@expo/vector-icons';
import { VOCABULARY_ACTIONS } from '@/hooks/useVocabulary';
import { isDue, isLearned, State } from '@/utils/fsrs';
import { useVibration } from '@/hooks/useVibration';
import VibrantTouchableOpacity from '@/components/TouchableOpacity';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS } from '@/constants/App';

function WordItem({ item, refreshedAt }) {

    const isDark = useColorScheme() === 'dark';
    const { userVocabulary, vocabularyDispatch } = useVocabularyContext();
    const { isOnline } = useNetwork();
    const { userProgress } = useProgress();
    const vibrate = useVibration();
    const [isDeleting, setIsDeleting] = useState(false);

    const word = item;
    const article = item.article ?? '';
    const written_form = item.written_form;
    const translations = item.translations?.join(', ') ?? '';
    const level = item.level ?? null;

    const current_language = userProgress?.languages?.find(lang => lang.is_current_language);
    const learning_language_code = current_language?.learning_language?.code;
    // Wiktionary is opened in the user's native language, so the entry for
    // the word is explained in a language they already read
    const native_language_code = current_language?.native_language?.code || 'en';

    const UserVocabularyEntry = word ? userVocabulary[word.id] : null;
    const swipeableRef = useRef(null);

    // "now" is pinned to the last pull-to-refresh (falling back to mount
    // time), not read fresh on every render - otherwise this would need a
    // ticking timer to stay accurate. Pulling to refresh (see VocabularyList/
    // index.tsx) bumps refreshedAt, which recomputes this against the
    // current time even though next_review_at itself hasn't changed.
    const now = refreshedAt ?? Date.now();
    const isNextReviewDue = isDue(UserVocabularyEntry, new Date(now));
    const isWordLearned = isLearned(UserVocabularyEntry);
    const nextReviewLabel = useMemo(() => {
        if (!UserVocabularyEntry?.next_review_at) return '';
        const msRemaining = new Date(UserVocabularyEntry.next_review_at).getTime() - now;
        if (msRemaining <= 0) return '';
        const totalMinutes = Math.floor(msRemaining / 60000);
        const days = Math.floor(totalMinutes / 1440);
        const hours = Math.floor(totalMinutes / 60);
        if (days > 0) return `${days} days`;
        if (hours > 0) return `${hours} hours`;
        return `${totalMinutes} minutes`;
    }, [UserVocabularyEntry?.next_review_at, now]);
    
    // Get half of screen width for swipe threshold
    const screenWidth = Dimensions.get('window').width;
    const swipeThreshold = screenWidth / 2;

    // Remove word from vocabulary (swipe to delete)
    const handleRemoveWord = useCallback(() => {
        if (!word || isDeleting) return;
        setIsDeleting(true);
        vibrate(20, { type: 'button' });
        vocabularyDispatch({
            type: VOCABULARY_ACTIONS.REMOVE,
            payload: { wordId: word.id },
        });
    }, [word, vocabularyDispatch, isDeleting]);

    const renderLeftActions = useCallback((progress, translation) => {
        if (!UserVocabularyEntry) return null;

        return (
            <SwipeActionReveal translation={translation}>
                <TouchableOpacity
                    style={styles.deleteAction}
                    onPress={() => {
                        handleRemoveWord();
                        swipeableRef.current?.close();
                    }}
                >
                    <SwipeActionScale translation={translation} threshold={swipeThreshold} style={{ alignItems: 'center' }}>
                        <Ionicons name="trash-outline" size={24} color="#fff" />
                        <Text style={styles.deleteActionText}>Delete</Text>
                    </SwipeActionScale>
                </TouchableOpacity>
            </SwipeActionReveal>
        );
    }, [UserVocabularyEntry, handleRemoveWord, swipeThreshold]);

    // Add word to vocabulary
    const handleAddWord = useCallback(() => {
        if (!word) return;
        vocabularyDispatch({
            type: VOCABULARY_ACTIONS.ADD,
            payload: {
                wordId: word.id,
            },
        });
    }, [word, vocabularyDispatch, current_language]);

    // Starts a learned word over as a new one, due now. Not a review rated
    // "Again": FSRS keeps months of stability for a word forgotten soon after
    // it was seeded, so it would hardly come back.
    const handleForgotWord = useCallback(() => {
        if (!word) return;
        vocabularyDispatch({
            type: VOCABULARY_ACTIONS.UPDATE,
            payload: {
                wordId: word.id,
                next_review_at: new Date(now).toISOString(),
                stability: null,
                difficulty: null,
                fsrs_state: State.New,
                learning_steps: 0,
            },
        });
    }, [word, vocabularyDispatch, now]);

    // Opens the word's page on the native-language Wiktionary in the in-app
    // browser, e.g. en.wiktionary.org/wiki/σπίτι for an English speaker
    // learning Greek
    const handleDictionaryLookup = useCallback(() => {
        if (!written_form) return;
        // Normalized for Wiktionary's titles, e.g. vowel marks dropped from
        // Persian words (داشتَن -> داشتن)
        const url = wiktionaryUrl(written_form, learning_language_code, native_language_code);
        openInAppBrowser(url).catch((err) => {
            console.warn('[wiktionary] Failed to open browser:', err?.message);
        });
    }, [learning_language_code, native_language_code, written_form]);

    // Don't render if item is being deleted
    if (isDeleting) {
        return null;
    }

    return (
        <ReanimatedSwipeable
            ref={swipeableRef}
            renderLeftActions={renderLeftActions}
            onSwipeableWillOpen={(direction) => {
                // ReanimatedSwipeable reports the left actions opening as 'right'
                if (direction === 'right') {
                    handleRemoveWord();
                }
            }}
            leftThreshold={swipeThreshold}
            overshootLeft={false}
            enabled={!!UserVocabularyEntry && !isDeleting}
        >
        <View style={[styles.row, isDark && { backgroundColor: DARK_COLORS.surface, borderBottomColor: DARK_COLORS.border }]}>
            <View style={[styles.wordRow]}>
                <View style={{ flexDirection: 'row', flex: 1 }}>
                    <Text style={[{ marginTop: 2, marginRight: 12 }, isDark && { color: DARK_COLORS.text }]}>{article || ''}</Text>
                    <View style={styles.written_formTranslationRow}>
                        <Text style={[styles.written_form, isDark && { color: DARK_COLORS.text }]}>{written_form}</Text>
                        <Text style={[styles.translationText, isDark && { color: DARK_COLORS.textSecondary }]}>{translations}</Text>
                        {isWordLearned && (
                            <View style={styles.learnedRow}>
                                <Text style={[styles.nextReviewText, styles.learnedText]}>Learned</Text>
                                <VibrantTouchableOpacity onPress={handleForgotWord} hitSlop={10} accessibilityRole="button">
                                    <Text style={[styles.nextReviewText, styles.forgotText, isDark && { color: DARK_COLORS.textSecondary }]}>I forgot this</Text>
                                </VibrantTouchableOpacity>
                            </View>
                        )}
                        {!isWordLearned && UserVocabularyEntry?.next_review_at && (
                            <Text style={[styles.nextReviewText, isDark && { color: DARK_COLORS.textSecondary }, isNextReviewDue && styles.nextReviewDueText]}>
                                {isNextReviewDue ? 'Due now' : `Next review: ${nextReviewLabel}`}
                            </Text>
                        )}
                    </View>
                </View>
                <View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginHorizontal: 10 }}>
                        <Text style={isDark && { color: DARK_COLORS.text }}>{level}</Text>

                        {!UserVocabularyEntry && (
                            // Add new Vocabulary word - tracked words show no button here,
                            // just the due-date badge above (see nextReviewLabel)
                            <VibrantTouchableOpacity style={styles.addButton} onPress={handleAddWord}>
                                <Text style={styles.addButtonText}>+</Text>
                            </VibrantTouchableOpacity>
                        )}
                        {/* wiktionary icon */}
                        {isOnline && (
                            <VibrantTouchableOpacity
                                style={styles.dictionaryButton}
                                onPress={handleDictionaryLookup}
                            >
                                <Image
                                    source={require("@/assets/images/Wiktionary-logo.svg.png")}
                                    style={{
                                        width: 35,
                                        height: 35,
                                    }}
                                />
                            </VibrantTouchableOpacity>
                        )}
                    </View>
                </View>
            </View>
        </View>
        </ReanimatedSwipeable>
    );
}

const styles = StyleSheet.create({
    row: {
        zIndex: 1,
        borderBottomWidth: 2,
        borderBottomColor: '#f0f0f0',
        backgroundColor: '#fff',
    },
    deleteAction: {
        backgroundColor: '#e74c3c',
        justifyContent: 'center',
        alignItems: 'center',
        width: Dimensions.get('window').width / 2,
    },
    deleteActionText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '600',
        marginTop: 4,
    },
    wordRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',

        paddingVertical: 10
    },
    written_formTranslationRow: {
        flexDirection: 'column',
        alignItems: 'flex-start',
        flexShrink: 1,
    },
    written_form: {
        fontSize: 16,
        color: '#333',
        fontWeight: '600',
    },
    translationText: {
        fontSize: 14,
        color: '#666',
    },
    nextReviewText: {
        fontSize: 12,
        color: '#999',
        marginTop: 2,
    },
    nextReviewDueText: {
        color: '#e07b00',
        fontWeight: '600',
    },
    learnedRow: {
        flexDirection: 'row',
        gap: 12,
    },
    learnedText: {
        color: '#2e9e5b',
        fontWeight: '600',
    },
    forgotText: {
        textDecorationLine: 'underline',
    },
    addButton: {
        width: 38,
        height: 38,
        borderRadius: 16,
        backgroundColor: '#007bff',
        alignItems: 'center',
        justifyContent: 'center',
    },
    addButtonText: {
        color: '#fff',
        fontSize: 20,
        lineHeight: 20,
    },

    dictionaryButton: {
        width: 38,
        height: 38,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
export default memo(WordItem, (prevProps, nextProps) => {
    // Return true if props are equal (don't re-render), false if they differ (re-render)
    return prevProps.item === nextProps.item && prevProps.refreshedAt === nextProps.refreshedAt;
});