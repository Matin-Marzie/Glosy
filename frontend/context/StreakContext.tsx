import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { usePersistedState } from '../hooks/usePersistedState';
import { STREAK_REVIEW_WORDS } from '../constants/App';
import { STORAGE_KEYS, validators } from '../constants/defaults';
import { getStreak } from '../api/user';
import { useReminderSettings } from './ReminderContext';
import { cancelStreakReminder, getNotificationPermissionStatus, requestNotificationPermission, scheduleStreakReminder } from '../utils/notifications';
import { addReviewedWord, computeStreak, cutStreak as findCutStreak, localDate, lostStreak as findLostStreak, newGameSession, offlineDeadline as findOfflineDeadline, playedDates, streakExtension, streakReminder, takeSyncBatch, type CutStreak, type GameSession, type LostStreak, type ReviewedWords, type ServerStreak, type Streak, type StreakExtension } from '../utils/streak';

// Finished games not yet on the server, in the same shape as the vocabulary
// and sentence change-sets, so useBackendSync sends them with everything else.
export type GameSessionChanges = {
  inserts: Record<string, GameSession>;
  updates: Record<string, never>;
  deletes: Record<string, never>;
};

export const DEFAULT_GAME_SESSIONS: GameSessionChanges = { inserts: {}, updates: {}, deletes: {} };

// What one sync sends of the queue (see takeSyncBatch).
export const gameSessionsSyncBatch = (changes: GameSessionChanges) => takeSyncBatch(changes);

type StreakContextType = {
  streak: Streak;
  // Call when the user finishes a game: extends the streak, offline too.
  // Returns what it did to the streak, for <StreakExtended>, or null when a
  // game was already finished today (the streak grows once a day).
  recordGameFinished: (game: string) => StreakExtension | null;
  // Call when the user rates a word outside a game (finishing a game counts
  // by itself). The STREAK_REVIEW_WORDS-th different word of the day, in any
  // language, counts like a finished game and returns the same.
  recordWordReviewed: (wordId: number | string) => StreakExtension | null;
  // The card review's streak celebration until it's closed. Here and not in
  // that screen, so closing the screen first doesn't lose it.
  reviewStreak: StreakExtension | null;
  setReviewStreak: (extension: StreakExtension | null) => void;
  // How many different words that is so far today, up to STREAK_REVIEW_WORDS
  wordsReviewedToday: number;
  gameSessions: GameSessionChanges;
  isGameSessionsLoaded: boolean;
  isStreakLoaded: boolean;
  // After a sync: drops the sessions it sent, adds the ones the server
  // stored (`storedIds`) to the saved activity year, and shows the server's
  // streak.
  onGameSessionsSynced: (sent: GameSessionChanges, serverStreak?: ServerStreak, storedIds?: string[]) => void;
  // The current year's games per day as the server has them, saved on the
  // phone so the activity heatmap opens without a request (null until first
  // loaded). Kept up to date by syncs; cleared on logout.
  activityYear: ActivityYear | null;
  isActivityYearLoaded: boolean;
  saveActivityYear: (activity: ActivityYear) => void;
  // The first finished game ever (YYYY-MM-DD), here or on the server, or null
  firstGameDay: string | null;
  // A streak that ended and hasn't had its "streak ended" message yet, or null
  lostStreak: LostStreak | null;
  // The message was shown: don't show it again for this streak
  dismissLostStreak: () => void;
  // Days in a row played that no longer all count, because the oldest
  // weren't synced within STREAK_SYNC_DAYS: a guest's 7-day cap, or a
  // signed-in user's streak lost to being offline. null if none.
  cutStreak: CutStreak | null;
  // cutStreak, unless its "offline too long" message was already shown
  unseenCutStreak: CutStreak | null;
  dismissCutStreak: () => void;
  // When a signed-in user offline since before today must go online by to
  // keep their streak, or null
  offlineDeadline: { deadline: string; daysLeft: number } | null;
  // Reads the streak from the server, e.g. after signing in.
  refreshStreak: () => Promise<void>;
  // Forgets this phone's streak data, on logout.
  clearStreak: () => void;
  // Drops games not yet synced, when signing in chose to overwrite this
  // phone's guest progress with the account's.
  discardUnsyncedGames: () => void;
};

// The current year's activity as last loaded from the server, for one account
export type ActivityYear = {
  // The account's id, so another account never sees it
  owner: string;
  year: number;
  days: Record<string, number>;
  // The day it was last loaded from the server (YYYY-MM-DD), to refresh it
  // once a day for games synced from another phone
  fetchedOn: string;
};

const StreakContext = createContext<StreakContextType | null>(null);

// Milliseconds until the next local midnight, when "today" changes.
const msUntilMidnight = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
};

export const StreakProvider = ({ children }: { children: React.ReactNode }) => {
  const {
    value: gameSessions,
    setValue: setGameSessions,
    isLoaded: isGameSessionsLoaded,
  } = usePersistedState(STORAGE_KEYS.GAME_SESSIONS, DEFAULT_GAME_SESSIONS, validators.gameSessions);
  const {
    value: serverStreak,
    setValue: setServerStreak,
    isLoaded: isStreakLoaded,
  } = usePersistedState(STORAGE_KEYS.STREAK, null, validators.streak);

  const {
    value: reviewedToday,
    setValue: setReviewedToday,
  } = usePersistedState(STORAGE_KEYS.REVIEWED_TODAY, null, validators.reviewedToday);

  // The streak breaks or stays alive as days pass, so "today" is re-read when
  // the app comes back to the front and at midnight while it stays open.
  const [today, setToday] = useState(localDate);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(localDate());
    });
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => setToday(localDate()), msUntilMidnight() + 1000);
    return () => clearTimeout(timer);
  }, [today]);

  // The latest values, so recordGameFinished can read them and still never
  // change: games call it from an effect, which would re-run (and record
  // the game again) if it changed with every streak update.
  const latest = useRef({ serverStreak, gameSessions });
  latest.current = { serverStreak, gameSessions };

  const recordGameFinished = useCallback((game: string): StreakExtension | null => {
    const { id, session } = newGameSession(game);
    const server = latest.current.serverStreak as ServerStreak | null;
    const pending = Object.values((latest.current.gameSessions as GameSessionChanges).inserts).map((s) => s.local_date);
    const extension = streakExtension(
      computeStreak(server, pending, session.local_date),
      playedDates(server, pending),
      session.local_date,
    );
    setToday(session.local_date);
    setGameSessions((prev: GameSessionChanges) => ({ ...prev, inserts: { ...prev.inserts, [id]: session } }));
    return extension;
  }, [setGameSessions]);

  const [reviewStreak, setReviewStreak] = useState<StreakExtension | null>(null);

  // Read and updated right away, so two quick ratings both count
  const reviewedRef = useRef<ReviewedWords | null>(null);
  reviewedRef.current = reviewedToday as ReviewedWords | null;

  const recordWordReviewed = useCallback((wordId: number | string): StreakExtension | null => {
    const day = localDate();
    const pending = Object.values((latest.current.gameSessions as GameSessionChanges).inserts).map((s) => s.local_date);
    if (computeStreak(latest.current.serverStreak as ServerStreak | null, pending, day).extendedToday) return null;

    const reviewed = addReviewedWord(reviewedRef.current, wordId, day);
    const isEnough = reviewed.wordIds.length >= STREAK_REVIEW_WORDS;
    // Used up once it extends the streak. Kept, it would block the day if the
    // server then refuses the session (the phone's clock was ahead): never
    // extended, with nothing left to count.
    const next = isEnough ? null : reviewed;
    reviewedRef.current = next;
    setReviewedToday(next);
    return isEnough ? recordGameFinished('review') : null;
  }, [setReviewedToday, recordGameFinished]);

  // Words counted under a later date than today: the phone's clock was ahead
  // and is right again. They mustn't count when that day really comes.
  useEffect(() => {
    if (reviewedToday && (reviewedToday as ReviewedWords).date > today) setReviewedToday(null);
  }, [reviewedToday, today, setReviewedToday]);

  // Bumped by every sync result, so a slower read started before it can't
  // replace its newer streak with an older one.
  const syncedVersion = useRef(0);

  // The day the server's streak was last confirmed (a refresh or a sync
  // answered), YYYY-MM-DD. The streak is read from the server at most once a
  // day: in between, only games here (which the phone knows) or the change of
  // day (which it computes) change it; once a day picks up games played on
  // another phone. Cleared on logout, so a new login always reads it.
  const {
    value: streakFetchedOn,
    setValue: setStreakFetchedOn,
  } = usePersistedState(STORAGE_KEYS.STREAK_FETCHED_ON, null, validators.streakLostSeen);
  // Confirmed today. Until then the saved copy may be out of date (e.g. a
  // game played on another phone), too unsure to tell the user their streak
  // ended.
  const isServerStreakFresh = streakFetchedOn === today;
  const isRefreshing = useRef(false);
  const {
    value: lostSeen,
    setValue: setLostSeen,
    isLoaded: isLostSeenLoaded,
  } = usePersistedState(STORAGE_KEYS.STREAK_LOST_SEEN, null, validators.streakLostSeen);
  const {
    value: cutSeen,
    setValue: setCutSeen,
    isLoaded: isCutSeenLoaded,
  } = usePersistedState(STORAGE_KEYS.STREAK_CUT_SEEN, null, validators.streakLostSeen);

  const {
    value: activityYear,
    setValue: setActivityYear,
    isLoaded: isActivityYearLoaded,
  } = usePersistedState(STORAGE_KEYS.ACTIVITY_YEAR, null, validators.activityYear);

  const onGameSessionsSynced = useCallback((sent: GameSessionChanges, synced?: ServerStreak, storedIds?: string[]) => {
    // The games now on the server join the saved year, so the heatmap stays
    // right without asking again. Only the ones stored by this sync: one sent
    // again after a lost answer was already counted.
    if (storedIds?.length) {
      setActivityYear((prev: ActivityYear | null) => {
        if (!prev) return prev;
        const days = { ...prev.days };
        for (const id of storedIds) {
          const date = sent.inserts[id]?.local_date;
          if (date?.startsWith(`${prev.year}-`)) days[date] = (days[date] ?? 0) + 1;
        }
        return { ...prev, days };
      });
    }
    // Only the sent ones: a game finished while the sync was running stays.
    setGameSessions((prev: GameSessionChanges) => {
      const inserts = { ...prev.inserts };
      for (const id of Object.keys(sent.inserts)) delete inserts[id];
      return { ...prev, inserts };
    });
    if (synced) {
      syncedVersion.current += 1;
      setServerStreak(synced);
      setStreakFetchedOn(localDate());
    }
  }, [setGameSessions, setServerStreak, setActivityYear, setStreakFetchedOn]);

  // Reads the streak from the server, unless it was already confirmed today
  const refreshStreak = useCallback(async () => {
    if (isServerStreakFresh || isRefreshing.current) return;
    isRefreshing.current = true;
    const version = syncedVersion.current;
    try {
      const fresh = await getStreak();
      if (syncedVersion.current === version) setServerStreak(fresh);
      setStreakFetchedOn(localDate());
    } catch {
      // Offline or the server is busy: keep showing the saved streak, and
      // try again next time
    } finally {
      isRefreshing.current = false;
    }
  }, [isServerStreakFresh, setServerStreak, setStreakFetchedOn]);

  const clearStreak = useCallback(() => {
    syncedVersion.current += 1;
    setGameSessions(DEFAULT_GAME_SESSIONS);
    setServerStreak(null);
    setStreakFetchedOn(null);
    setLostSeen(null);
    setCutSeen(null);
    setActivityYear(null);
    setReviewedToday(null);
    setReviewStreak(null);
  }, [setReviewedToday, setGameSessions, setServerStreak, setStreakFetchedOn, setLostSeen, setCutSeen, setActivityYear]);

  const discardUnsyncedGames = useCallback(() => {
    setGameSessions(DEFAULT_GAME_SESSIONS);
    setReviewedToday(null);
  }, [setReviewedToday, setGameSessions]);

  const streak = useMemo(() => computeStreak(
    serverStreak as ServerStreak | null,
    Object.values((gameSessions as GameSessionChanges).inserts).map((session) => session.local_date),
    today,
  ), [serverStreak, gameSessions, today]);

  // The evening reminder, rescheduled whenever the streak changes. Finishing
  // a game sets extendedToday, which moves it from tonight to tomorrow, so it
  // only goes off on a day without a finished game. Calls run one at a time,
  // so a quick change can't leave an older reminder scheduled.
  const { streakReminderSettings, setStreakReminderSettings, isStreakReminderSettingsLoaded } = useReminderSettings();
  const reminderQueue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    if (!isStreakReminderSettingsLoaded || !isGameSessionsLoaded || !isStreakLoaded) return;
    const reminder = streakReminderSettings.enabled ? streakReminder(streak) : null;
    reminderQueue.current = reminderQueue.current
      .then(() => (reminder ? scheduleStreakReminder(reminder.at, reminder.length) : cancelStreakReminder()))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStreakReminderSettingsLoaded, isGameSessionsLoaded, isStreakLoaded, streakReminderSettings.enabled,
    streakReminderSettings.askedPermission, streak.current, streak.extendedToday, today]);

  // The reminder is on by default but needs notification permission. Ask
  // once, the first time the user has a streak to keep: right after their
  // first finished game. Asking again is left to the settings switch.
  useEffect(() => {
    if (!streak.extendedToday || !isStreakReminderSettingsLoaded) return;
    if (!streakReminderSettings.enabled || streakReminderSettings.askedPermission) return;
    (async () => {
      if (await getNotificationPermissionStatus() === 'undetermined') await requestNotificationPermission();
      // Also re-runs the scheduling above, now that permission may be granted
      setStreakReminderSettings((prev: typeof streakReminderSettings) => ({ ...prev, askedPermission: true }));
    })();
  }, [streak.extendedToday, isStreakReminderSettingsLoaded, streakReminderSettings.enabled, streakReminderSettings.askedPermission, setStreakReminderSettings]);

  const firstGameDay = useMemo(() => {
    const dates = Object.values((gameSessions as GameSessionChanges).inserts).map((session) => session.local_date);
    const serverFirst = (serverStreak as ServerStreak | null)?.first_day;
    if (serverFirst) dates.push(serverFirst);
    return dates.length ? dates.sort()[0] : null;
  }, [gameSessions, serverStreak]);

  // A guest has no server copy, so the phone's own games are the whole story
  const lost = useMemo(() => {
    if (!isLostSeenLoaded || !isStreakLoaded || !isGameSessionsLoaded) return null;
    const server = serverStreak as ServerStreak | null;
    if (server && !isServerStreakFresh) return null;
    const pending = Object.values((gameSessions as GameSessionChanges).inserts).map((session) => session.local_date);
    const found = findLostStreak(server, pending, today);
    // Only a streak that ended after the last one shown: games synced too late
    // can make the server's run end earlier than the phone said, and that
    // same loss mustn't be announced twice
    return found && (lostSeen === null || found.lastDay > lostSeen) ? found : null;
  }, [isLostSeenLoaded, isStreakLoaded, isGameSessionsLoaded, serverStreak, isServerStreakFresh, gameSessions, today, lostSeen]);

  const dismissLostStreak = useCallback(() => {
    if (lost) setLostSeen(lost.lastDay);
  }, [lost, setLostSeen]);

  const pendingDates = useMemo(
    () => Object.values((gameSessions as GameSessionChanges).inserts).map((session) => session.local_date),
    [gameSessions],
  );
  const cut = useMemo(
    () => findCutStreak(serverStreak as ServerStreak | null, pendingDates, today),
    [serverStreak, pendingDates, today],
  );
  const unseenCut = isCutSeenLoaded && cut && cut.start !== cutSeen ? cut : null;
  const dismissCutStreak = useCallback(() => {
    if (cut) setCutSeen(cut.start);
  }, [cut, setCutSeen]);
  const offlineDeadline = useMemo(() => findOfflineDeadline(pendingDates, today), [pendingDates, today]);

  const reviewed = reviewedToday as ReviewedWords | null;
  const wordsReviewedToday = reviewed?.date === today ? reviewed.wordIds.length : 0;

  const value = useMemo(() => ({
    streak,
    firstGameDay,
    lostStreak: lost,
    dismissLostStreak,
    cutStreak: cut,
    unseenCutStreak: unseenCut,
    dismissCutStreak,
    offlineDeadline,
    activityYear: activityYear as ActivityYear | null,
    isActivityYearLoaded,
    saveActivityYear: setActivityYear as (activity: ActivityYear) => void,
    recordGameFinished,
    recordWordReviewed,
    reviewStreak,
    setReviewStreak,
    wordsReviewedToday,
    gameSessions: gameSessions as GameSessionChanges,
    isGameSessionsLoaded,
    isStreakLoaded,
    onGameSessionsSynced,
    refreshStreak,
    clearStreak,
    discardUnsyncedGames,
  }), [streak, firstGameDay, lost, dismissLostStreak, cut, unseenCut, dismissCutStreak, offlineDeadline, activityYear, isActivityYearLoaded, setActivityYear, recordGameFinished, recordWordReviewed, reviewStreak, wordsReviewedToday, gameSessions, isGameSessionsLoaded, isStreakLoaded, onGameSessionsSynced, refreshStreak, clearStreak, discardUnsyncedGames]);

  return <StreakContext.Provider value={value}>{children}</StreakContext.Provider>;
};

export const useStreak = () => {
  const context = useContext(StreakContext);
  if (!context) {
    throw new Error('useStreak must be used within a StreakProvider');
  }
  return context;
};

export default StreakContext;
