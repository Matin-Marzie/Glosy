import React, { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Alert, BackHandler, Dimensions } from 'react-native';
import { BottomSheetModal, BottomSheetScrollView, BottomSheetView, BottomSheetBackdrop } from '@gorhom/bottom-sheet';
import type { BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import type { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import type { SharedValue } from 'react-native-reanimated';
import { SwipeActionReveal, SwipeActionScale } from '@/components/SwipeActionScale';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontAwesome } from '@expo/vector-icons';
import TouchableOpacity from '@/components/TouchableOpacity';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import { formatCompactNumber } from '@/utils/formatCompactNumber';
import { LANGUAGES_META } from '@/constants/SupportedLanguages';
import { useProgress } from '@/context/ProgressContext';
import { useNetwork } from '@/context/NetworkContext';
import { useAuth } from '@/context/AuthContext';
import { useVocabularyContext } from '@/context/VocabularyContext';
import { useSentenceContext } from '@/context/SentenceContext';
import { useDictionaryContext } from '@/context/DictionaryContext';
import { useLevelCheck } from '@/hooks/useLevelCheck';
import { VOCABULARY_ACTIONS, DEFAULT_VOCABULARY_CHANGES } from '@/hooks/useVocabulary';
import { expandUserVocabulary } from '@/utils/expandVocabulary';
import { SENTENCE_ACTIONS, DEFAULT_SENTENCE_CHANGES } from '@/hooks/useSentences';
import { getFinishedLevel, getLevelProgress, getPendingLevelUp, getTargetLevel, keepHigherLevels } from '@/utils/levelProgress';
import { getLearningLanguageChangeWait, recordLearningLanguageChange, formatLearningLanguageChangeWait } from '@/utils/learningLanguageChangeLimit';
import { switchCurrentLanguage, addLanguage as addLanguageApi, deleteLanguage as deleteLanguageApi } from '@/api/language';
import LanguageSelectionSlide from '@/app/onboarding/components/LanguageSelectionSlide';
import ProficiencySlide from '@/app/onboarding/components/ProficiencySlide';

const getLanguageMeta = (languageId) =>
    Object.values(LANGUAGES_META).find((l) => l.id === Number(languageId));

// Progress from the finished level to the one being learned: N ####---- A1 82%. Without a percent
// (not known yet) the bar is empty and has no number.
const LevelBar = ({ level, nextLevel, percent, isDark }) => {
    const labelStyle = [styles.levelLabel, isDark && { color: DARK_COLORS.text }];
    return (
        <View
            style={styles.levelProgress}
            accessible
            accessibilityLabel={percent == null ? `Level ${level}` : `Level ${level}, ${percent}% of ${nextLevel ?? level} words learned`}
        >
            <Text style={labelStyle}>{level}</Text>
            <View style={[styles.levelTrack, isDark && { backgroundColor: DARK_COLORS.border }]}>
                <View style={[styles.levelFill, { width: `${percent ?? 0}%` }]} />
            </View>
            {nextLevel && <Text style={labelStyle}>{nextLevel}</Text>}
            {percent != null && (
                <Text style={[styles.levelPercent, isDark && { color: DARK_COLORS.textSecondary }]}>{percent}%</Text>
            )}
        </View>
    );
};

// The current language's bar, worked out from its words. The sheet's content
// only exists while the sheet is open, so that happens once per opening (again
// only if the dictionary or level changes). That's also when the percentage is
// saved, for when this isn't the current language any more, and when the user
// moves up a level (also done after the day's streak, see StreakThenLevelUp).
// LevelUpCelebration then shows it; until it's closed the bar stays full.
const CurrentLevelBar = ({ language, paused, isDark }) => {
    const { setUserProgress } = useProgress();
    const { userVocabulary } = useVocabularyContext();
    const { dictionary } = useDictionaryContext();
    const checkLevel = useLevelCheck();

    const level = language.proficiency_level || 'N';
    const pending = getPendingLevelUp(language);

    // The saved one while this language's dictionary isn't the loaded one
    const percent = useMemo(() => {
        if (!dictionary?.words || dictionary.language_code !== language.learning_language?.code) return language.level_percent;
        return getLevelProgress(dictionary.words, userVocabulary, level).percent;
    }, [dictionary, userVocabulary, level, language.learning_language?.code, language.level_percent]);

    // Paused while a language is being switched or deleted: the current
    // language and the vocabulary then change one after the other, and the
    // old vocabulary must not count for the new language.
    const isSaved = percent === language.level_percent;
    useEffect(() => {
        if (paused || isSaved) return;
        setUserProgress((prev) => ({
            ...prev,
            languages: prev.languages.map((l) => (
                l.is_current_language && l.id === language.id ? { ...l, level_percent: percent } : l
            )),
        }));
    }, [paused, isSaved, percent, language.id, setUserProgress]);

    useEffect(() => {
        if (!paused && percent === 100) checkLevel();
        // checkLevel is new each render; these are what its result depends on
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [paused, percent, level, dictionary]);

    return (
        <LevelBar
            level={getFinishedLevel(pending?.from ?? level)}
            nextLevel={pending ? getFinishedLevel(pending.to) : getTargetLevel(level)}
            percent={pending ? 100 : percent}
            isDark={isDark}
        />
    );
};

const SWITCH_FAILED_MESSAGE = 'Changing language is not possible at this point. Please try again later.';

// How long to wait for the sheet's onDismiss before applying a finished
// switch anyway (the close animation normally takes well under this)
const PENDING_SWITCH_FALLBACK_MS = 1500;

// Gap between clearing the old dictionary and applying the new one, so the
// cheap "no dictionary" render commits (and the old data becomes garbage)
// before the new data is built on top of it
const CLEAR_BEFORE_FILL_MS = 50;

const SWIPE_THRESHOLD = Dimensions.get('window').width / 3;

// A language row that can be swiped right to reveal (and, past the
// threshold, auto-trigger) delete - mirrors the swipe-to-delete pattern
// already used for vocabulary words in VocabularyListItem.js.
const LanguageRow = ({
    language, meta, nativeMeta, displayName, isCurrent, isSwitchingThis, isDeletingThis,
    anyActionInProgress, disabled, canDeleteLanguage, isDark, onSelect, onDelete,
}) => {
    const swipeableRef = useRef<SwipeableMethods>(null);

    const renderLeftActions = useCallback((_progress: SharedValue<number>, translation: SharedValue<number>) => {
        return (
            <SwipeActionReveal translation={translation}>
                <TouchableOpacity
                    style={styles.deleteAction}
                    onPress={() => {
                        swipeableRef.current?.close();
                        onDelete();
                    }}
                >
                    <SwipeActionScale translation={translation} threshold={SWIPE_THRESHOLD} style={{ alignItems: 'center' }}>
                        <FontAwesome name="trash-o" size={22} color="#fff" />
                        <Text style={styles.deleteActionText}>Delete</Text>
                    </SwipeActionScale>
                </TouchableOpacity>
            </SwipeActionReveal>
        );
    }, [onDelete]);

    return (
        <ReanimatedSwipeable
            ref={swipeableRef}
            renderLeftActions={renderLeftActions}
            leftThreshold={SWIPE_THRESHOLD}
            overshootLeft={false}
            enabled={canDeleteLanguage && !anyActionInProgress}
            onSwipeableWillOpen={(direction) => {
                // ReanimatedSwipeable reports the left actions opening as 'right'
                if (direction === 'right') {
                    swipeableRef.current?.close();
                    onDelete();
                }
            }}
            containerStyle={styles.swipeableContainer}
        >
            <TouchableOpacity
                style={[
                    styles.row,
                    isDark && { backgroundColor: DARK_COLORS.background, borderColor: DARK_COLORS.border },
                    isCurrent && styles.rowSelected,
                    disabled && !isCurrent && styles.rowDisabled,
                ]}
                disabled={disabled}
                onPress={onSelect}
            >
                <Text style={styles.flag}>{meta?.flag || '🏳️'}</Text>

                <View style={styles.rowText}>
                    <Text style={[styles.languageName, isDark && { color: DARK_COLORS.text }]}>
                        {displayName}
                    </Text>
                    <Text style={[styles.languageSub, isDark && { color: DARK_COLORS.textSecondary }]}>
                        from {nativeMeta?.name || language.native_language?.name} · {getFinishedLevel(language.proficiency_level)} · ⭐ {formatCompactNumber(language.experience || 0)} XP
                    </Text>
                    {isCurrent ? (
                        <CurrentLevelBar language={language} paused={anyActionInProgress} isDark={isDark} />
                    ) : (
                        <LevelBar
                            level={getFinishedLevel(language.proficiency_level)}
                            nextLevel={getTargetLevel(language.proficiency_level || 'N')}
                            percent={language.level_percent}
                            isDark={isDark}
                        />
                    )}
                </View>

                {(isSwitchingThis || isDeletingThis) ? (
                    <ActivityIndicator size="small" color={PRIMARY_COLOR} />
                ) : isCurrent ? (
                    <FontAwesome name="check-circle" size={22} color={PRIMARY_COLOR} />
                ) : null}
            </TouchableOpacity>
        </ReanimatedSwipeable>
    );
};

const LanguageSwitchSheet = forwardRef<BottomSheetModal>((_props, ref) => {
    const isDark = useColorScheme() === 'dark';
    const insets = useSafeAreaInsets();
    const snapPoints = useMemo(() => ['50%', '90%', '100%'], []);

    const { userProgress, setUserProgress } = useProgress();
    const { isOnline } = useNetwork();
    const { isAuthenticated, forceSync } = useAuth();
    const { vocabularyDispatch, setVocabularyChanges } = useVocabularyContext();
    const { sentenceDispatch, setSentenceChanges } = useSentenceContext();
    const { prefetchDictionary, clearDictionary, applyPrefetchedDictionary } = useDictionaryContext();

    const [switchingId, setSwitchingId] = useState<number | string | null>(null);
    const [deletingId, setDeletingId] = useState<number | string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [isSheetOpen, setIsSheetOpen] = useState(false);

    // A finished switch's local updates, waiting for the sheet to close
    const pendingSwitchRef = useRef<(() => void) | null>(null);
    const runPendingSwitch = useCallback((source: string) => {
        const apply = pendingSwitchRef.current;
        if (!apply) return;
        pendingSwitchRef.current = null;

        // Clear first, then fill - see clearDictionary. The old dictionary is
        // released by the clear render, so the old and new ones are never
        // alive at the same time. The fill is still one synchronous block.
        clearDictionary();
        setTimeout(() => {
            apply();
        }, CLEAR_BEFORE_FILL_MS);
    }, [clearDictionary]);

    // 'list' shows the account's languages; 'select'/'level' are the two
    // steps of the add-language flow, reusing the onboarding slides.
    const [mode, setMode] = useState<'list' | 'select' | 'level'>('list');
    const [addNative, setAddNative] = useState<{ id: number; name: string; code: string } | null>(null);
    const [addTarget, setAddTarget] = useState<{ id: number; name: string; code: string } | null>(null);
    const [addLevel, setAddLevel] = useState<string | null>('N');
    const [isAddingLanguage, setIsAddingLanguage] = useState(false);
    const [addError, setAddError] = useState<string | null>(null);

    // Newest-added language first
    const languages = useMemo(() => {
        const list = userProgress?.languages || [];
        return [...list].sort(
            (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
        );
    }, [userProgress?.languages]);

    const excludePairs = useMemo(
        () => languages.map((l) => ({
            nativeId: Number(l.native_language?.id),
            targetId: Number(l.learning_language?.id),
        })),
        [languages]
    );

    // Until a level-up has been celebrated, the languages can't be changed:
    // the celebration is for the current one
    const isLevelingUp = languages.some((l) => l.is_current_language && getPendingLevelUp(l) !== null);

    // Not while a switch or delete is in progress - the new language would be
    // added while the account's languages are still changing
    const canAddLanguage = isAuthenticated && isOnline && switchingId === null && deletingId === null && !isLevelingUp;
    // A user must always have at least one language
    const canDeleteLanguage = isAuthenticated && isOnline && languages.length > 1 && !isLevelingUp;

    const handleSelect = useCallback(async (language) => {
        if (language.is_current_language || switchingId !== null) return;
        if (!isOnline) return;

        setErrorMessage(null);

        const waitMs = await getLearningLanguageChangeWait();
        if (waitMs > 0) {
            setErrorMessage(formatLearningLanguageChangeWait(waitMs));
            return;
        }

        setSwitchingId(language.id);

        // Every request that can fail runs before anything local changes - if
        // one fails, the user stays on their current language untouched.
        try {
            if (isAuthenticated) {
                // Flush any pending vocabulary changes while they're still
                // attributed to the OLD current language - once we switch,
                // any changes left un-synced would get wrongly attributed
                // to the new language on the next background sync.
                const syncedOk = await forceSync();
                if (!syncedOk) {
                    setErrorMessage(SWITCH_FAILED_MESSAGE);
                    return;
                }
            }

            // Download the new language's dictionary before switching, so the
            // switch never leaves the user on a language without one
            const learningCode = language.learning_language?.code;
            const nativeCode = language.native_language?.code;
            const dictionaryOk = await prefetchDictionary(learningCode, nativeCode);
            if (!dictionaryOk) {
                setErrorMessage(SWITCH_FAILED_MESSAGE);
                return;
            }

            // The server switch (if any) is the last request that can fail.
            // The local updates are collected here and applied only once the
            // sheet has finished closing: applying them in the same JS task
            // as dismiss() made the big list re-render (thousands of words)
            // collide with the sheet's close animation and froze the app for
            // ~15s. They're still applied together, in one synchronous block.
            let applySwitch: () => void;
            if (isAuthenticated) {
                const response = await switchCurrentLanguage(Number(language.id));
                const newVocabulary = expandUserVocabulary(response.user_vocabulary);

                applySwitch = () => {
                    // No awaits in here - every update lands in the same
                    // render, so screens like Home match the new vocabulary
                    // against the new dictionary once, not first against the old one
                    applyPrefetchedDictionary(learningCode, nativeCode);
                    setUserProgress((prev) => ({
                        ...prev,
                        languages: response.user_progress.languages,
                    }));
                    vocabularyDispatch({ type: VOCABULARY_ACTIONS.SET, payload: newVocabulary });
                    sentenceDispatch({ type: SENTENCE_ACTIONS.SET, payload: response.user_sentences });
                    // Defensive: the flush above should have already cleared this,
                    // but the new vocabulary/sentences just replaced local state
                    // wholesale, so any leftover entries here can no longer apply
                    // to anything.
                    setVocabularyChanges(DEFAULT_VOCABULARY_CHANGES);
                    setSentenceChanges(DEFAULT_SENTENCE_CHANGES);
                };
            } else {
                // Guest accounts never accumulate more than one language today,
                // but handle it locally just in case - no server state to touch.
                applySwitch = () => {
                    applyPrefetchedDictionary(learningCode, nativeCode);
                    setUserProgress((prev) => ({
                        ...prev,
                        languages: (prev.languages || []).map((l) => ({
                            ...l,
                            is_current_language: l.id === language.id,
                        })),
                    }));
                };
            }

            recordLearningLanguageChange();

            // Dictionary and Reels both react to the userProgress update in
            // applySwitch on their own (DictionaryContext and ReelsContext each
            // watch the current language codes internally and refetch
            // themselves) - no need to trigger those fetches from here. The
            // dictionary one sees the pair is already shown and does nothing.

            if (ref && 'current' in ref && ref.current) {
                pendingSwitchRef.current = applySwitch;
                ref.current.dismiss();
                // Fallback in case onDismiss never fires (e.g. the sheet was
                // already closing) - whichever comes first applies it, once
                setTimeout(() => runPendingSwitch('fallback timer'), PENDING_SWITCH_FALLBACK_MS);
            } else {
                pendingSwitchRef.current = applySwitch;
                runPendingSwitch('no sheet ref');
            }
        } catch (err) {
            console.warn('Language switch failed:', err);
            setErrorMessage(SWITCH_FAILED_MESSAGE);
        } finally {
            setSwitchingId(null);
        }
    }, [switchingId, isOnline, isAuthenticated, forceSync, prefetchDictionary, applyPrefetchedDictionary, runPendingSwitch, setUserProgress, vocabularyDispatch, setVocabularyChanges, sentenceDispatch, setSentenceChanges, ref]);

    const performDeleteLanguage = useCallback(async (language) => {
        setErrorMessage(null);
        setDeletingId(language.id);

        try {
            const response = await deleteLanguageApi(Number(language.id));

            await setUserProgress((prev) => ({
                ...prev,
                languages: keepHigherLevels(prev.languages, response.user_progress.languages),
            }));

            // Only present when the deleted language was current - another
            // language was promoted and its vocabulary/sentences returned;
            // otherwise the current language (and its vocabulary/sentences/
            // *Changes) is untouched.
            if (response.user_vocabulary) {
                vocabularyDispatch({ type: VOCABULARY_ACTIONS.SET, payload: expandUserVocabulary(response.user_vocabulary) });
                await setVocabularyChanges(DEFAULT_VOCABULARY_CHANGES);
            }
            if (response.user_sentences) {
                sentenceDispatch({ type: SENTENCE_ACTIONS.SET, payload: response.user_sentences });
                await setSentenceChanges(DEFAULT_SENTENCE_CHANGES);
            }
        } catch (err) {
            setErrorMessage(err.message || 'Could not delete language. Please try again.');
        } finally {
            setDeletingId(null);
        }
    }, [setUserProgress, vocabularyDispatch, setVocabularyChanges, sentenceDispatch, setSentenceChanges]);

    // Deleting a language is irreversible (all its vocabulary progress goes
    // with it), so this asks twice before actually calling the API.
    const handleDeleteLanguage = useCallback((language, displayName) => {
        if (!canDeleteLanguage || switchingId !== null || deletingId !== null) return;

        Alert.alert(
            'Remove Language ⚠️',
            `This will permanently delete your progress and vocabulary for ${displayName}. This action cannot be undone.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => {
                        Alert.alert(
                            'Are you absolutely sure? ⚠️',
                            `${displayName} and everything you've learned in it will be gone for good.`,
                            [
                                { text: 'Cancel', style: 'cancel' },
                                {
                                    text: 'Delete Permanently',
                                    style: 'destructive',
                                    onPress: () => performDeleteLanguage(language),
                                },
                            ]
                        );
                    },
                },
            ]
        );
    }, [canDeleteLanguage, switchingId, deletingId, performDeleteLanguage]);

    const handleOpenAddLanguage = useCallback(() => {
        if (!canAddLanguage) return;
        setAddError(null);
        setAddNative(null);
        setAddTarget(null);
        setAddLevel('N');
        setMode('select');
        if (ref && 'current' in ref) {
            ref.current?.snapToIndex(1);
        }
    }, [canAddLanguage, ref]);

    const handleGoToLevelStep = useCallback(() => {
        setMode('level');
        // Full height here - the proficiency list + Continue button need
        // more room than they get at 90%, which crowds the button against
        // the hardware/gesture nav bar.
        if (ref && 'current' in ref) {
            ref.current?.snapToIndex(2);
        }
    }, [ref]);

    const handleBackFromAdd = useCallback(() => {
        if (mode === 'level') {
            setMode('select');
            if (ref && 'current' in ref) {
                ref.current?.snapToIndex(1);
            }
            return;
        }
        setMode('list');
        if (ref && 'current' in ref) {
            ref.current?.snapToIndex(0);
        }
    }, [mode, ref]);

    const handleSubmitAddLanguage = useCallback(async () => {
        if (!addNative || !addTarget || !addLevel || isAddingLanguage) return;

        setAddError(null);

        const waitMs = await getLearningLanguageChangeWait();
        if (waitMs > 0) {
            setAddError(formatLearningLanguageChangeWait(waitMs));
            return;
        }

        setIsAddingLanguage(true);

        try {
            // Flush pending changes for the CURRENT language before adding a
            // new one - same reasoning as switching: once the new language
            // becomes current, un-synced changes would be wrongly attributed.
            const syncedOk = await forceSync();
            if (!syncedOk) {
                setAddError('Could not sync your progress. Please try again.');
                return;
            }

            // Download the dictionary before adding, same as switching: if it
            // fails, the user would be on the new language with the old one's
            // dictionary. DictionaryContext shows it once the language changes.
            const dictionaryOk = await prefetchDictionary(addTarget.code, addNative.code);
            if (!dictionaryOk) {
                setAddError('Could not load the dictionary. Please try again.');
                return;
            }

            const response = await addLanguageApi({
                native_language_id: addNative.id,
                learning_language_id: addTarget.id,
                proficiency_level: addLevel,
            });

            await setUserProgress((prev) => ({
                ...prev,
                languages: response.user_progress.languages,
            }));
            vocabularyDispatch({ type: VOCABULARY_ACTIONS.SET, payload: expandUserVocabulary(response.user_vocabulary) });
            await setVocabularyChanges(DEFAULT_VOCABULARY_CHANGES);
            // Always empty for a newly-added pair (no proficiency-based seed
            // for sentences) - dispatched anyway for uniform response handling.
            sentenceDispatch({ type: SENTENCE_ACTIONS.SET, payload: response.user_sentences });
            await setSentenceChanges(DEFAULT_SENTENCE_CHANGES);
            recordLearningLanguageChange();

            setMode('list');
            if (ref && 'current' in ref) {
                ref.current?.snapToIndex(0);
            }
        } catch (err) {
            setAddError(err.message || 'Could not add language. Please try again.');
        } finally {
            setIsAddingLanguage(false);
        }
    }, [addNative, addTarget, addLevel, isAddingLanguage, forceSync, prefetchDictionary, setUserProgress, vocabularyDispatch, setVocabularyChanges, sentenceDispatch, setSentenceChanges, ref]);

    const handleDismiss = useCallback(() => {
        runPendingSwitch('onDismiss');
        setMode('list');
        setAddNative(null);
        setAddTarget(null);
        setAddLevel('N');
        setAddError(null);
        setIsAddingLanguage(false);
        setErrorMessage(null);
        // Any in-flight switch/delete still completes in the background (its
        // own finally block clears these too) - this just avoids a stale
        // stuck spinner if the sheet is reopened before that settles.
        setSwitchingId(null);
        setDeletingId(null);
    }, [runPendingSwitch]);

    // While the current language is changing, the user can't close the sheet
    // (swipe down, backdrop tap or back button) - it closes itself once the
    // switch succeeds, or stays open to show the error if it fails.
    const isChangingLanguage = switchingId !== null || isAddingLanguage;

    const renderBackdrop = useCallback((props: BottomSheetBackdropProps) => (
        <BottomSheetBackdrop
            {...props}
            disappearsOnIndex={-1}
            appearsOnIndex={0}
            pressBehavior={isChangingLanguage ? 'none' : 'close'}
            opacity={0.5}
        />
    ), [isChangingLanguage]);

    const handleSheetChange = useCallback((index: number) => {
        setIsSheetOpen(index >= 0);
    }, []);

    // Android hardware/gesture back: step back through the add-language
    // flow one level at a time (mirrors onboarding's own back-through-slides
    // behavior) before dismissing the sheet, instead of navigating away
    // while it's open.
    useEffect(() => {
        if (!isSheetOpen) return;
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            if (isChangingLanguage) return true;
            if (mode !== 'list') {
                handleBackFromAdd();
            } else if (ref && 'current' in ref) {
                ref.current?.dismiss();
            }
            return true;
        });
        return () => sub.remove();
    }, [isSheetOpen, isChangingLanguage, mode, handleBackFromAdd, ref]);

    return (
        <BottomSheetModal
            index={0}
            ref={ref}
            snapPoints={snapPoints}
            enablePanDownToClose={!isChangingLanguage}
            topInset={insets.top}
            backdropComponent={renderBackdrop}
            backgroundStyle={isDark ? { backgroundColor: DARK_COLORS.surface } : undefined}
            handleIndicatorStyle={isDark ? { backgroundColor: DARK_COLORS.border } : undefined}
            onDismiss={handleDismiss}
            onChange={handleSheetChange}
        >
            {mode === 'list' ? (
                <BottomSheetScrollView
                    contentContainerStyle={[styles.contentContainer, { paddingBottom: Math.max(32, insets.bottom + 16) }]}
                >
                    <Text style={[styles.title, isDark && { color: DARK_COLORS.text }]}>Your Languages</Text>

                    {!isOnline && (
                        <Text style={[styles.note, styles.listNote, isDark && { color: DARK_COLORS.textMuted }]}>
                            Connect to the internet to switch languages.
                        </Text>
                    )}

                    {errorMessage && <Text style={[styles.error, styles.listError]}>{errorMessage}</Text>}

                    {languages.map((language) => {
                        const meta = getLanguageMeta(language.learning_language?.id);
                        const nativeMeta = getLanguageMeta(language.native_language?.id);
                        const displayName = meta?.name || language.learning_language?.name;
                        const isCurrent = language.is_current_language;
                        const isSwitchingThis = switchingId === language.id;
                        const isDeletingThis = deletingId === language.id;
                        const anyActionInProgress = switchingId !== null || deletingId !== null;
                        const disabled = anyActionInProgress || isLevelingUp || (!isOnline && !isCurrent);

                        return (
                            <LanguageRow
                                key={language.id ?? `${language.learning_language?.id}-${language.native_language?.id}`}
                                language={language}
                                meta={meta}
                                nativeMeta={nativeMeta}
                                displayName={displayName}
                                isCurrent={isCurrent}
                                isSwitchingThis={isSwitchingThis}
                                isDeletingThis={isDeletingThis}
                                anyActionInProgress={anyActionInProgress}
                                disabled={disabled}
                                canDeleteLanguage={canDeleteLanguage}
                                isDark={isDark}
                                onSelect={() => handleSelect(language)}
                                onDelete={() => handleDeleteLanguage(language, displayName)}
                            />
                        );
                    })}

                    <TouchableOpacity
                        style={[
                            styles.addButton,
                            isDark && { borderColor: DARK_COLORS.border },
                            !canAddLanguage && styles.rowDisabled,
                        ]}
                        disabled={!canAddLanguage}
                        onPress={handleOpenAddLanguage}
                    >
                        <FontAwesome name="plus" size={16} color={PRIMARY_COLOR} />
                        <Text style={[styles.addButtonText, isDark && { color: DARK_COLORS.text }]}>Add a language</Text>
                    </TouchableOpacity>

                    {!isAuthenticated ? (
                        <Text style={[styles.note, isDark && { color: DARK_COLORS.textMuted }]}>
                            Sign in to add another language.
                        </Text>
                    ) : !isOnline ? (
                        <Text style={[styles.note, isDark && { color: DARK_COLORS.textMuted }]}>
                            Connect to the internet to add a language.
                        </Text>
                    ) : null}
                </BottomSheetScrollView>
            ) : (
                <BottomSheetView style={[styles.addFlowContainer, { paddingBottom: insets.bottom }]}>
                    <View style={styles.addFlowHeader}>
                        <TouchableOpacity onPress={handleBackFromAdd} style={styles.backButton}>
                            <FontAwesome name="chevron-left" size={20} color={isDark ? DARK_COLORS.text : '#333'} />
                        </TouchableOpacity>
                    </View>

                    {addError && <Text style={styles.error}>{addError}</Text>}

                    {mode === 'select' && (
                        <LanguageSelectionSlide
                            onNext={handleGoToLevelStep}
                            selectedNative={addNative}
                            selectedTarget={addTarget}
                            setSelectedNative={setAddNative}
                            setSelectedTarget={setAddTarget}
                            excludePairs={excludePairs}
                        />
                    )}

                    {mode === 'level' && (
                        <View style={styles.addFlowStep}>
                            <ProficiencySlide
                                onNext={handleSubmitAddLanguage}
                                selectedLevel={addLevel}
                                setSelectedLevel={setAddLevel}
                                selectedLearningLanguage={addTarget}
                            />
                            {isAddingLanguage && (
                                <View style={[styles.addOverlay, isDark && { backgroundColor: 'rgba(18, 18, 18, 0.7)' }]}>
                                    <ActivityIndicator size="large" color={PRIMARY_COLOR} />
                                </View>
                            )}
                        </View>
                    )}
                </BottomSheetView>
            )}
        </BottomSheetModal>
    );
});

LanguageSwitchSheet.displayName = 'LanguageSwitchSheet';

export default LanguageSwitchSheet;

const styles = StyleSheet.create({
    contentContainer: {
        padding: 20,
        paddingBottom: 32,
    },
    title: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 16,
        color: '#333',
    },
    swipeableContainer: {
        marginBottom: 10,
        borderRadius: 12,
        overflow: 'hidden',
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#e0e0e0',
        backgroundColor: '#f9f9f9',
    },
    rowSelected: {
        borderColor: PRIMARY_COLOR,
    },
    rowDisabled: {
        opacity: 0.5,
    },
    flag: {
        fontSize: 28,
    },
    rowText: {
        flex: 1,
    },
    deleteAction: {
        width: SWIPE_THRESHOLD,
        backgroundColor: '#d32f2f',
        justifyContent: 'center',
        alignItems: 'center',
    },
    deleteActionText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '600',
        marginTop: 4,
    },
    languageName: {
        fontSize: 16,
        fontWeight: '600',
        color: '#333',
    },
    languageSub: {
        fontSize: 13,
        color: '#777',
        marginTop: 2,
    },
    levelProgress: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 6,
    },
    levelLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#333',
    },
    levelTrack: {
        flex: 1,
        height: 6,
        borderRadius: 3,
        overflow: 'hidden',
        backgroundColor: '#e0e0e0',
    },
    levelFill: {
        height: '100%',
        borderRadius: 3,
        backgroundColor: PRIMARY_COLOR,
    },
    levelPercent: {
        fontSize: 12,
        color: '#777',
    },
    addButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        padding: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#c9c9c9',
        marginBottom: 4,
    },
    addButtonText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#333',
    },
    note: {
        fontSize: 13,
        color: '#888',
        textAlign: 'center',
        marginTop: 4,
    },
    // Sits under the title like listError, so it's visible without
    // scrolling past a long list
    listNote: {
        textAlign: 'left',
        marginTop: -8,
        marginBottom: 12,
    },
    error: {
        fontSize: 13,
        color: '#d32f2f',
        textAlign: 'center',
        marginTop: 8,
    },
    // Sits between the title and the language rows, so it's visible without
    // scrolling past a long list
    listError: {
        textAlign: 'left',
        marginTop: -8,
        marginBottom: 12,
    },
    addFlowContainer: {
        flex: 1,
    },
    addFlowHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingTop: 4,
    },
    backButton: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    addFlowStep: {
        flex: 1,
        // Extra clearance below the Continue button so it isn't obscured by
        // the Android hardware/gesture nav bar - insets.bottom alone isn't
        // enough here since the sheet doesn't get accurate edge-to-edge
        // insets outside of a native (non-Expo-Go) build.
        marginBottom: 28,
    },
    addOverlay: {
        ...StyleSheet.absoluteFill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.6)',
    },
});
