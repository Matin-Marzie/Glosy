import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { usePersistedState } from '../hooks/usePersistedState';
import { STORAGE_KEYS, validators } from '../constants/defaults';
import { getStreak } from '../api/user';
import { computeStreak, localDate, newGameSession, takeSyncBatch, type GameSession, type ServerStreak, type Streak } from '../utils/streak';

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
  recordGameFinished: (game: string) => void;
  gameSessions: GameSessionChanges;
  isGameSessionsLoaded: boolean;
  isStreakLoaded: boolean;
  // After a sync: drops the sessions it sent and shows the server's streak.
  onGameSessionsSynced: (sent: GameSessionChanges, serverStreak?: ServerStreak) => void;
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

  const recordGameFinished = useCallback((game: string) => {
    const { id, session } = newGameSession(game);
    setToday(session.local_date);
    setGameSessions((prev: GameSessionChanges) => ({ ...prev, inserts: { ...prev.inserts, [id]: session } }));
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

  const value = useMemo(() => ({
    streak,
    recordGameFinished,
    gameSessions: gameSessions as GameSessionChanges,
    isGameSessionsLoaded,
    isStreakLoaded,
    onGameSessionsSynced,
    refreshStreak,
    clearStreak,
    discardUnsyncedGames,
  }), [streak, recordGameFinished, gameSessions, isGameSessionsLoaded, isStreakLoaded, onGameSessionsSynced, refreshStreak, clearStreak, discardUnsyncedGames]);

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
