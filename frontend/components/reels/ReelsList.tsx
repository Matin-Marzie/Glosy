import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  StyleSheet,
  Dimensions,
  Platform,
  Alert,
} from 'react-native';
import { useFocusEffect, useIsFocused } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useReelsContext } from '@/context/ReelsContext';
import { useAuth } from '@/context/AuthContext';
import { useVocabularyContext } from '@/context/VocabularyContext';
import { PRIMARY_COLOR } from '@/constants/App';
import { ReelItem } from './ReelItem';
import { ReelActionsBottomSheetModal } from './ReelActionsBottomSheetModal';
import { ReportBottomSheetModal } from '@/components/ReportBottomSheetModal';
import { ReviewBottomSheetModal } from './ReviewBottomSheetModal';
import TouchableOpacity from '@/components/TouchableOpacity';
import { reportReel as reportReelRequest, toggleSaveReel } from '@/api/reelCreation';
import { isDue, Rating, type FsrsVocabEntry } from '@/utils/fsrs';
import StreakExtended from '@/components/streak/StreakExtended';
import StreakModal from '@/components/streak/StreakModal';
import { useLevelCheck } from '@/hooks/useLevelCheck';
import { useStreak } from '@/context/StreakContext';
import type { StreakExtension } from '@/utils/streak';
import type { Reel } from '@/types/dialogue';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

// Minimum time between two onEndReached-triggered fetch attempts - long
// enough to absorb FlatList re-firing onEndReached several times in a row
// for the same swipe (layout recalculation, no new content added), short
// enough that a genuine later swipe-up-at-the-end isn't left waiting.
const END_REACHED_RETRY_COOLDOWN_MS = 3000;

interface ReelsListProps {
  // Called by the parent screen to render the loading / error states before this list mounts
  onRetry: () => void;
}

// Paged, full-screen vertical FlatList of reels.
// Handles viewability tracking, infinite scroll, and tab-focus awareness.
export function ReelsList({ onRetry }: ReelsListProps) {
  const isFocused = useIsFocused();

  // For popups that follow a request: the user may have left the reels screen
  // (or the list may be gone) by the time it answers, and then nothing shows.
  const isOnScreenRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      isOnScreenRef.current = true;
      return () => {
        isOnScreenRef.current = false;
      };
    }, [])
  );
  const showAlert = useCallback((title: string, message: string) => {
    if (isOnScreenRef.current) Alert.alert(title, message);
  }, []);

  const { isAuthenticated } = useAuth();
  const { userVocabulary, reviewWord } = useVocabularyContext();
  const { reels, isLoading, isFetchingMore, fetchReels } = useReelsContext();
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);

  // Only the item that covers ≥ 50 % of the viewport is considered "active"
  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 50,
  }).current;

  const onViewableItemsChanged = useCallback(({ viewableItems }: any) => {
    if (viewableItems.length > 0) {
      setActiveIndex(viewableItems[0].index);
    }
  }, []);

  const viewabilityConfigCallbackPairs = useRef([
    { viewabilityConfig, onViewableItemsChanged },
  ]).current;

  const [optionsReel, setOptionsReel] = useState<Reel | null>(null);
  // Overrides the reel's own user_interaction.is_saved once the user toggles
  // it locally, so a reel that started pre-saved can be un-saved too.
  const [savedOverrides, setSavedOverrides] = useState<Map<string, boolean>>(new Map());
  const reelActionsSheetRef = useRef<BottomSheetModal>(null);

  const [reportReelTarget, setReportReelTarget] = useState<Reel | null>(null);
  const reportReelSheetRef = useRef<BottomSheetModal>(null);

  // Spaced-repetition review gate: when the user tries to swipe FORWARD
  // (to the next reel) away from a reel carrying a Stage 2 due word
  // (item.review_word), clamp them back to it and open this sheet instead
  // of letting them proceed - "watch it, then rate the word before moving
  // on". Swiping backward (to a previous reel) is never touched.
  //
  // Clamped in real time from onScroll (not corrected after the fact from
  // onMomentumScrollEnd) - reacting only once the gesture has already
  // settled meant the user saw the next reel first, and depending on that
  // event firing/ordering reliably turned out to be flaky. onScroll fires
  // continuously during the drag, so the very first pixel past the
  // resting boundary gets clamped before the next reel is ever visible.
  // activeIndex is safe to read directly here (not a drag-start snapshot):
  // it only updates once the NEXT item crosses 50% visibility, which is
  // far later in the gesture than "one pixel past the boundary".
  //
  // reviewedReelIdsRef tracks which gated reels have already been rated
  // this session, so scrolling back to one doesn't re-gate it. gatingReel
  // itself doubles as an in-flight guard so repeated onScroll firings
  // while pinned at the boundary don't re-trigger .present() every frame.
  // A manual dismiss without rating clears gatingReel without marking it
  // reviewed, so the next forward attempt re-gates the same reel - no way
  // to permanently get stuck, but also no way to skip it without trying.
  const [gatingReel, setGatingReel] = useState<Reel | null>(null);
  const [reviewRating, setReviewRating] = useState<Rating | null>(null);
  const reviewedReelIdsRef = useRef<Set<string | number>>(new Set());
  const reviewSheetRef = useRef<BottomSheetModal>(null);

  // A word is rated once: not again on the same reel, nor when it's no longer
  // due because it was rated elsewhere (another reel, the flashcards) since
  // the feed was loaded. After that the sheet only shows it.
  const [isReviewDone, setIsReviewDone] = useState(false);
  const vocabularyRef = useRef(userVocabulary as Record<string, FsrsVocabEntry>);
  vocabularyRef.current = userVocabulary as Record<string, FsrsVocabEntry>;
  const canReview = useCallback((reel: Reel) => {
    if (!reel.review_word || reviewedReelIdsRef.current.has(reel.id)) return false;
    return isDue(vocabularyRef.current[reel.review_word.id]);
  }, []);

  // A review can be the one that extends the day's streak: celebrated once
  // the review sheet, which is on top of everything, has closed
  const { recordWordReviewed } = useStreak();
  const checkLevel = useLevelCheck();
  const pendingStreakRef = useRef<StreakExtension | null>(null);
  const [streakExtension, setStreakExtension] = useState<StreakExtension | null>(null);
  const handleStreakClose = () => {
    setStreakExtension(null);
    checkLevel();
  };

  const handleScroll = useCallback((event: any) => {
    if (gatingReel) return;
    const activeReel = reels[activeIndex] as Reel | undefined;
    if (!activeReel || !canReview(activeReel)) return;

    const boundary = activeIndex * SCREEN_HEIGHT;
    if (event.nativeEvent.contentOffset.y > boundary + 1) {
      flatListRef.current?.scrollToOffset({ offset: boundary, animated: false });
      setGatingReel(activeReel);
      setIsReviewDone(false);
      reviewSheetRef.current?.present();
    }
  }, [reels, activeIndex, gatingReel, canReview]);

  const handleReviewRatingChange = useCallback((rating: Rating) => {
    // Only the first tap counts, also while the sheet is closing
    if (!gatingReel?.review_word || reviewedReelIdsRef.current.has(gatingReel.id)) return;
    setReviewRating(rating);
    reviewWord(gatingReel.review_word.id, rating);
    pendingStreakRef.current = recordWordReviewed(gatingReel.review_word.id) ?? pendingStreakRef.current;

    reviewedReelIdsRef.current.add(gatingReel.id);

    // Brief pause so the tapped rating's highlight is visible before the
    // sheet closes, instead of vanishing the instant it's picked
    setTimeout(() => {
      reviewSheetRef.current?.dismiss();
    }, 400);
  }, [gatingReel, reviewWord, recordWordReviewed]);

  const handleReviewSheetChange = useCallback((index: number) => {
    if (index < 0) {
      setGatingReel(null);
      setReviewRating(null);
      if (pendingStreakRef.current) {
        setStreakExtension(pendingStreakRef.current);
        pendingStreakRef.current = null;
      }
    }
  }, []);

  // Manual entry point into the same review sheet the forward-swipe gate
  // (handleScroll) opens automatically - lets the user rate a due word
  // proactively instead of waiting to be stopped by it. RightSideActionBar
  // only ever calls this for a reel that actually has review_word set. Once
  // the word is rated, it opens the sheet to see the word only.
  const handleOpenReview = useCallback((reel: Reel) => {
    if (!reel.review_word) return;
    setGatingReel(reel);
    setIsReviewDone(!canReview(reel));
    reviewSheetRef.current?.present();
  }, [canReview]);

  const handleMoreOptions = useCallback((reel: Reel) => {
    setOptionsReel(reel);
    reelActionsSheetRef.current?.present();
  }, []);

  // Optimistically flips the bookmark instantly, then persists to the
  // backend. On failure, rolls back to exactly the pre-tap state. Guests
  // get the local-only toggle with no persistence, same as the like button.
  const handleToggleSave = useCallback((reel: Reel) => {
    const key = reel.id.toString();
    const prevSaved = savedOverrides.has(key) ? savedOverrides.get(key)! : !!reel.user_interaction?.is_saved;
    const nextSaved = !prevSaved;

    setSavedOverrides((prev) => {
      const next = new Map(prev);
      next.set(key, nextSaved);
      return next;
    });

    if (!isAuthenticated) return;

    toggleSaveReel(reel.id)
      .then(({ is_saved }) => {
        setSavedOverrides((prev) => {
          const next = new Map(prev);
          next.set(key, is_saved);
          return next;
        });
      })
      .catch(() => {
        setSavedOverrides((prev) => {
          const next = new Map(prev);
          next.set(key, prevSaved);
          return next;
        });
      });
  }, [savedOverrides, isAuthenticated]);

  // Opens the report-reasons sheet right after ReelActionsBottomSheetModal
  // dismisses itself (both are independent BottomSheetModal instances under
  // the same app-level BottomSheetModalProvider, so presenting one while the
  // other finishes its dismiss animation is safe).
  const handleReport = useCallback((reel: Reel) => {
    setReportReelTarget(reel);
    reportReelSheetRef.current?.present();
  }, []);

  const handleSelectReportReason = useCallback(async (reel: Reel, reason: string) => {
    try {
      await reportReelRequest(reel.id, reason);
      showAlert('Reel reported', 'Thanks for letting us know. Our team will review it.');
    } catch (error: any) {
      showAlert('Report failed', error?.message || 'Could not report this reel. Please try again.');
    }
  }, [showAlert]);

  const isOptionsReelSaved = !!optionsReel && (
    savedOverrides.has(optionsReel.id.toString())
      ? savedOverrides.get(optionsReel.id.toString())!
      : !!optionsReel.user_interaction?.is_saved
  );

  // The parent's full-screen error only shows when the list is empty, so a
  // failed refresh or "load more" is told in a popup instead.
  const fetchOrAlert = useCallback(async (refresh: boolean) => {
    const message = await fetchReels(refresh);
    if (message) showAlert('Error', message);
  }, [fetchReels, showAlert]);

  // Fetch the next page when the user approaches the end of the list.
  // Debounced by time (not by a persistent `error` flag) so a failed
  // attempt - e.g. the recommendation engine genuinely has nothing new
  // left within the cooldown window - doesn't permanently block every
  // later swipe-up-at-the-end from trying again; it only suppresses
  // FlatList re-firing this repeatedly on its own within the same swipe
  // (layout recalculation, no new content added).
  const lastEndReachedAttemptRef = useRef(0);
  const handleEndReached = useCallback(() => {
    if (isFetchingMore) return;
    const now = Date.now();
    if (now - lastEndReachedAttemptRef.current < END_REACHED_RETRY_COOLDOWN_MS) return;
    lastEndReachedAttemptRef.current = now;
    fetchOrAlert(false);
  }, [fetchOrAlert, isFetchingMore]);

  // Pull-to-refresh (top of the list)
  const handleRefresh = useCallback(() => {
    fetchOrAlert(true);
  }, [fetchOrAlert]);

  // Memoised render keeps ReelItem from re-rendering unless activeIndex or focus changes
  const renderItem = useCallback(
    ({ item, index }: any) => (
      <ReelItem
        item={item}
        isActive={index === activeIndex}
        isScreenFocused={isFocused && !streakExtension}
        onMoreOptions={handleMoreOptions}
        onReview={handleOpenReview}
      />
    ),
    [activeIndex, isFocused, streakExtension, handleMoreOptions, handleOpenReview]
  );

  const keyExtractor = useCallback((item: any) => item.id.toString(), []);

  // Pre-computed layout allows FlatList to skip measurement and scroll precisely
  const getItemLayout = useCallback(
    (_: any, index: number) => ({
      length: SCREEN_HEIGHT,
      offset: SCREEN_HEIGHT * index,
      index,
    }),
    []
  );

  // Shown when the list is empty and not in a loading / error state
  const ListEmptyComponent = useCallback(
    () => (
      <View style={styles.emptyContainer}>
        <FontAwesome name="film" size={64} color="#ccc" />
        <Text style={styles.emptyText}>No reels available</Text>
        <TouchableOpacity style={styles.retryButton} onPress={onRetry}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    ),
    [onRetry]
  );

  return (
    <View style={styles.container}>
      <FlatList
        ref={flatListRef}
        data={reels}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        // Full-screen snapping
        pagingEnabled
        horizontal={false}
        showsVerticalScrollIndicator={false}
        decelerationRate="fast"
        disableIntervalMomentum
        snapToInterval={SCREEN_HEIGHT}
        snapToAlignment="start"
        getItemLayout={getItemLayout}
        viewabilityConfigCallbackPairs={viewabilityConfigCallbackPairs}
        // Infinite scroll
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={ListEmptyComponent}
        // Spaced-repetition review gate - forward-only real-time clamp,
        // see handleScroll above. scrollEventThrottle keeps onScroll firing
        // often enough (~60fps) that the clamp catches the boundary before
        // the next reel becomes visible.
        onScroll={handleScroll}
        scrollEventThrottle={16}
        // Pull-to-refresh (top of the list). Requires bounces/overscroll
        // enabled, so this stays even though bounces={false} would
        // otherwise be the natural fit for a paged feed.
        refreshing={isLoading}
        onRefresh={handleRefresh}
        // Render budget — keep low to reduce memory pressure
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={3}
        removeClippedSubviews={Platform.OS === 'android'}
      />

      {/* Overlay, not a ListFooterComponent - a footer adds real height to
          the scrollable content, which breaks pagingEnabled's
          snapToInterval={SCREEN_HEIGHT} grid (the list settles into a
          partial extra "page" while this is visible, leaving a gap below
          the last reel). */}
      {isFetchingMore && (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="large" color={PRIMARY_COLOR} />
        </View>
      )}

      <ReelActionsBottomSheetModal
        ref={reelActionsSheetRef}
        reel={optionsReel}
        isSaved={isOptionsReelSaved}
        onToggleSave={handleToggleSave}
        onReport={handleReport}
      />

      <ReportBottomSheetModal
        ref={reportReelSheetRef}
        subject="reel"
        onSelectReason={(reason) => reportReelTarget && handleSelectReportReason(reportReelTarget, reason)}
      />

      <ReviewBottomSheetModal
        ref={reviewSheetRef}
        word={gatingReel?.review_word ?? null}
        value={reviewRating}
        isDone={isReviewDone}
        onChange={handleReviewRatingChange}
        onSheetChange={handleReviewSheetChange}
      />

      {/* A level-up found after it is shown by LevelUpCelebration, over the tabs */}
      <StreakModal visible={!!streakExtension && isFocused} onClose={handleStreakClose}>
        <StreakExtended extension={streakExtension} onContinue={handleStreakClose} />
      </StreakModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  loadingOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 40,
    alignItems: 'center',
  },
  // Takes the full screen height so the empty state is vertically centred
  emptyContainer: {
    height: SCREEN_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    color: '#ccc',
    marginTop: 16,
    fontSize: 18,
  },
  retryButton: {
    marginTop: 20,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: PRIMARY_COLOR,
    borderRadius: 25,
  },
  retryText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
