import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { usePersistedState } from '../hooks/usePersistedState';
import { STORAGE_KEYS, validators } from '../constants/defaults';
import { getStreak } from '../api/user';
import { useReminderSettings } from './ReminderContext';
import { cancelStreakReminder, getNotificationPermissionStatus, requestNotificationPermission, scheduleStreakReminder } from '../utils/notifications';
import { computeStreak, localDate, newGameSession, playedDates, streakExtension, streakReminder, takeSyncBatch, type GameSession, type ServerStreak, type Streak, type StreakExtension } from '../utils/streak';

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
  gameSessions: GameSessionChanges;
  isGameSessionsLoaded: boolean;
  isStreakLoaded: boolean;
  // After a sync: drops the sessions it sent and shows the server's streak.
  onGameSessionsSynced: (sent: GameSessionChanges, serverStreak?: ServerStreak) => void;
  // The first finished game ever (YYYY-MM-DD), here or on the server, or null
  firstGameDay: string | null;
  // Reads the streak from the server, e.g. after signing in.
  refreshStreak: () => Promise<void>;
  // Forgets this phone's streak data, on logout.
  clearStreak: () => void;
  // Drops games not yet synced, when signing in chose to overwrite this
  // phone's guest progress with the account's.
  discardUnsyncedGames: () => void;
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

  // Bumped by every sync result, so a slower read started before it can't
  // replace its newer streak with an older one.
  const syncedVersion = useRef(0);

  const onGameSessionsSynced = useCallback((sent: GameSessionChanges, synced?: ServerStreak) => {
    // Only the sent ones: a game finished while the sync was running stays.
    setGameSessions((prev: GameSessionChanges) => {
      const inserts = { ...prev.inserts };
      for (const id of Object.keys(sent.inserts)) delete inserts[id];
      return { ...prev, inserts };
    });
    if (synced) {
      syncedVersion.current += 1;
      setServerStreak(synced);
    }
  }, [setGameSessions, setServerStreak]);

  const refreshStreak = useCallback(async () => {
    const version = syncedVersion.current;
    try {
      const fresh = await getStreak();
      if (syncedVersion.current === version) setServerStreak(fresh);
    } catch {
      // Offline or the server is busy: keep showing the saved streak.
    }
  }, [setServerStreak]);

  const clearStreak = useCallback(() => {
    syncedVersion.current += 1;
    setGameSessions(DEFAULT_GAME_SESSIONS);
    setServerStreak(null);
  }, [setGameSessions, setServerStreak]);

  const discardUnsyncedGames = useCallback(() => {
    setGameSessions(DEFAULT_GAME_SESSIONS);
  }, [setGameSessions]);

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

  const value = useMemo(() => ({
    streak,
    firstGameDay,
    recordGameFinished,
    gameSessions: gameSessions as GameSessionChanges,
    isGameSessionsLoaded,
    isStreakLoaded,
    onGameSessionsSynced,
    refreshStreak,
    clearStreak,
    discardUnsyncedGames,
  }), [streak, firstGameDay, recordGameFinished, gameSessions, isGameSessionsLoaded, isStreakLoaded, onGameSessionsSynced, refreshStreak, clearStreak, discardUnsyncedGames]);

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
