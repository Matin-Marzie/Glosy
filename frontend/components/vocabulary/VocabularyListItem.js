import { useVocabularyContext } from '@/context/VocabularyContext';
import { useNetwork } from '@/context/NetworkContext';
import { useProgress } from '@/context/ProgressContext';
import { useKnownTranslations } from '@/context/KnownTranslationsContext';
import React, { useState, useCallback, useEffect, useMemo, useRef, memo } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Image, Dimensions } from 'react-native';
import { openInAppBrowser } from '@/utils/openInAppBrowser';
import { wiktionaryUrl } from '@/utils/wiktionary';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { SwipeActionReveal, SwipeActionScale } from '@/components/SwipeActionScale';
import { Ionicons } from '@expo/vector-icons';
import { VOCABULARY_ACTIONS } from '@/hooks/useVocabulary';
import { isDue, isLearned, ratingInterval, Rating } from '@/utils/fsrs';
import { REVIEW_RATING_OPTIONS } from '@/components/SR/ReviewFeedbackRow';
import { useVibration } from '@/hooks/useVibration';
import VibrantTouchableOpacity from '@/components/TouchableOpacity';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS } from '@/constants/App';
import { LANGUAGES_META } from '@/constants/SupportedLanguages';

// Width of each button revealed by swiping right. All five (Delete and the
// ratings) leave a strip of the row visible, to tap or drag it closed.
const ACTION_WIDTH = Math.min(80, (Dimensions.get('window').width * 0.88) / 5);
const DELETE = 'delete';

function WordItem({ item, refreshedAt }) {

    const isDark = useColorScheme() === 'dark';
    const { userVocabulary, vocabularyDispatch, reviewWord } = useVocabularyContext();
    const { isOnline } = useNetwork();
    const { userProgress } = useProgress();
    const knownTranslations = useKnownTranslations();
    const vibrate = useVibration();
    const [isDeleting, setIsDeleting] = useState(false);
    // { action, entry } from the press until the row has closed or gone; its
    // button shows a spinner meanwhile. action is DELETE or a Rating, entry
    // the word's entry before it.
    const [pending, setPending] = useState(null);
    // When the row was last swiped, which the ratings' intervals count from
    const [swipedAt, setSwipedAt] = useState(null);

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
    
    // How far left to swipe before releasing opens Wiktionary
    const lookupThreshold = Dimensions.get('window').width / 4;

    // Remove word from vocabulary
    const handleRemoveWord = useCallback(() => {
        if (!word || isDeleting) return;
        setIsDeleting(true);
        vocabularyDispatch({
            type: VOCABULARY_ACTIONS.REMOVE,
            payload: { wordId: word.id },
        });
    }, [word, vocabularyDispatch, isDeleting]);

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

    // Changing the vocabulary blocks the JS thread for a moment, so wait two
    // frames for the spinner to be on screen first. It's animated natively
    // and keeps spinning through the block.
    const runAction = useCallback((action) => {
        setPending({ action, entry: UserVocabularyEntry });
        requestAnimationFrame(() => requestAnimationFrame(() => {
            if (action === DELETE) handleRemoveWord();
            else reviewWord(word.id, action);
        }));
    }, [UserVocabularyEntry, handleRemoveWord, reviewWord, word]);

    // Close the row once the review has gone through. A deleted word's row
    // just disappears.
    useEffect(() => {
        if (pending && pending.entry !== UserVocabularyEntry) swipeableRef.current?.close();
    }, [pending, UserVocabularyEntry]);

    // The buttons keep showing the entry from before the press until the row
    // has closed, so they don't change under the spinner
    const actionsEntry = pending?.entry ?? UserVocabularyEntry;

    // Learned words aren't reviewed, so they can only be forgotten
    const ratings = useMemo(() => {
        const options = isLearned(actionsEntry)
            ? REVIEW_RATING_OPTIONS.filter(({ rating }) => rating === Rating.Again)
            : REVIEW_RATING_OPTIONS;
        // Not worked out for every row in the list, only once one is swiped
        return options.map((option) => ({
            ...option,
            interval: swipedAt ? ratingInterval(actionsEntry, option.rating, new Date(swipedAt)) : '',
        }));
    }, [actionsEntry, swipedAt]);

    // Stay open after the swipe until one is pressed
    const renderLeftActions = useCallback((progress, translation) => {
        if (!actionsEntry) return null;

        const renderButton = (action, color, accessibilityLabel, content) => (
            <VibrantTouchableOpacity
                key={action}
                style={[styles.swipeAction, { backgroundColor: color }]}
                accessibilityRole="button"
                accessibilityLabel={accessibilityLabel}
                disabled={!!pending}
                vibrationPattern={20}
                onPress={() => runAction(action)}
            >
                {pending?.action === action ? (
                    <ActivityIndicator color="#fff" />
                ) : (
                    <SwipeActionScale translation={translation} threshold={ACTION_WIDTH} style={{ alignItems: 'center' }}>
                        {content}
                    </SwipeActionScale>
                )}
            </VibrantTouchableOpacity>
        );

        return (
            <SwipeActionReveal translation={translation}>
                {renderButton(DELETE, '#6b7280', 'Delete', (
                    <>
                        <Ionicons name="trash-outline" size={20} color="#fff" />
                        <Text style={styles.swipeActionText}>Delete</Text>
                    </>
                ))}
                {ratings.map(({ label, rating, color, interval }) => renderButton(
                    rating,
                    color,
                    interval === 'Learned' ? `${label}, learned` : `${label}, next review in ${interval}`,
                    <>
                        {rating === Rating.Again && <Ionicons name="refresh-outline" size={18} color="#fff" />}
                        <Text style={styles.swipeActionText}>{label}</Text>
                        <Text style={styles.swipeActionInterval}>{interval}</Text>
                    </>
                ))}
            </SwipeActionReveal>
        );
    }, [actionsEntry, ratings, pending, runAction]);

    const renderRightActions = useCallback((progress, translation) => {
        if (!isOnline) return null;

        return (
            <SwipeActionReveal translation={translation} side="right">
                <View style={[styles.lookupAction, isDark && { backgroundColor: DARK_COLORS.border }]}>
                    <SwipeActionScale translation={translation} threshold={lookupThreshold} style={{ alignItems: 'center' }}>
                        <Image source={require("@/assets/images/Wiktionary-logo.svg.png")} style={{ width: 50, height: 50 }} resizeMode="contain" />
                    </SwipeActionScale>
                </View>
            </SwipeActionReveal>
        );
    }, [isOnline, isDark, lookupThreshold]);

    // Don't render if item is being deleted
    if (isDeleting) {
        return null;
    }

    return (
        <ReanimatedSwipeable
            ref={swipeableRef}
            renderLeftActions={renderLeftActions}
            renderRightActions={renderRightActions}
            onSwipeableWillOpen={(direction) => {
                // Called on release. ReanimatedSwipeable reports the right
                // actions opening as 'left'
                if (direction === 'left') {
                    swipeableRef.current?.close();
                    vibrate(20, { type: 'button' });
                    handleDictionaryLookup();
                }
            }}
            onSwipeableOpenStartDrag={() => setSwipedAt(Date.now())}
            onSwipeableClose={() => setPending(null)}
            leftThreshold={ACTION_WIDTH}
            rightThreshold={lookupThreshold}
            overshootLeft={false}
            overshootRight={false}
            // The default 10px lets a slightly slanted scroll on Android get
            // grabbed by a row.
            dragOffsetFromLeft={30}
            dragOffsetFromRight={-30}
            enabled={(!!UserVocabularyEntry || isOnline) && !pending}
        >
        <View style={[styles.row, isDark && { backgroundColor: DARK_COLORS.surface, borderBottomColor: DARK_COLORS.border }]}>
            <View style={[styles.wordRow]}>
                <View style={{ flexDirection: 'row', flex: 1 }}>
                    <Text style={[{ marginTop: 2, marginRight: 12 }, isDark && { color: DARK_COLORS.text }]}>{article || ''}</Text>
                    <View style={styles.written_formTranslationRow}>
                        <Text style={[styles.written_form, isDark && { color: DARK_COLORS.text }]}>{written_form}</Text>
                        <Text style={[styles.translationText, isDark && { color: DARK_COLORS.textSecondary }]}>{translations}</Text>
                        {/* Translations the user knows from their other languages */}
                        {Object.values(LANGUAGES_META).map(({ code, name }) => {
                            const known = knownTranslations[code]?.[item.id];
                            return known ? (
                                <Text
                                    key={code}
                                    style={[styles.translationText, isDark && { color: DARK_COLORS.textSecondary }]}
                                    accessibilityLabel={`${name}: ${known}`}
                                >
                                    {known}
                                </Text>
                            ) : null;
                        })}
                    </View>
                </View>
                <View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginHorizontal: 10 }}>
                        <Text style={isDark && { color: DARK_COLORS.text }}>{level}</Text>

                        {!UserVocabularyEntry && (
                            // Add new Vocabulary word - tracked words show no button here,
                            // just the due-date badge below (see nextReviewLabel)
                            <VibrantTouchableOpacity style={styles.addButton} onPress={handleAddWord}>
                                <Text style={styles.addButtonText}>+</Text>
                            </VibrantTouchableOpacity>
                        )}
                    </View>
                    {isWordLearned && (
                        <Text style={[styles.nextReviewText, styles.dueDateText, styles.learnedText]}>Learned</Text>
                    )}
                    {!isWordLearned && UserVocabularyEntry?.next_review_at && (
                        <Text style={[styles.nextReviewText, styles.dueDateText, isDark && { color: DARK_COLORS.textSecondary }, isNextReviewDue && styles.nextReviewDueText]}>
                            {isNextReviewDue ? 'Due now' : `Next review: ${nextReviewLabel}`}
                        </Text>
                    )}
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
    swipeAction: {
        justifyContent: 'center',
        alignItems: 'center',
        width: ACTION_WIDTH,
    },
    lookupAction: {
        backgroundColor: '#e5e7eb',
        justifyContent: 'center',
        alignItems: 'center',
        width: Dimensions.get('window').width / 3,
    },
    swipeActionText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '600',
    },
    swipeActionInterval: {
        color: '#fff',
        fontSize: 11,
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
    dueDateText: {
        textAlign: 'right',
        marginHorizontal: 10,
    },
    nextReviewDueText: {
        color: '#e07b00',
        fontWeight: '600',
    },
    learnedText: {
        color: '#2e9e5b',
        fontWeight: '600',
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
});
export default memo(WordItem, (prevProps, nextProps) => {
    // Return true if props are equal (don't re-render), false if they differ (re-render)
    return prevProps.item === nextProps.item && prevProps.refreshedAt === nextProps.refreshedAt;
});