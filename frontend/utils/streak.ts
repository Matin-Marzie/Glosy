// Daily streak logic, free of React so it can be tested on its own.
//
// A streak counts the calendar days in a row, in the user's own timezone, on
// which they finished at least one game. Dates are 'YYYY-MM-DD' strings, which
// compare correctly as text, and day arithmetic is done in UTC so daylight
// saving's 23- and 25-hour days can't shift a date.

// What the server last said: the latest run of days ending at last_day.
export type ServerStreak = {
  length: number;
  last_day: string | null;
  longest: number;
  // Dates with a finished game in the last two weeks (missing from older servers)
  recent_days?: string[];
  // The first finished game ever (missing from older servers)
  first_day?: string | null;
};

// A finished game, recorded on the phone and synced later.
export type GameSession = {
  game: string;
  completed_at: string;
  local_date: string;
  utc_offset_minutes: number;
};

export type Streak = {
  // Days in a row up to today, or up to yesterday if today has no game yet;
  // 0 once a whole day was missed.
  current: number;
  longest: number;
  // A game was finished today, so the streak is safe until tomorrow ends.
  extendedToday: boolean;
};

const pad = (n: number) => String(n).padStart(2, '0');

// The calendar date at `when` in the phone's own timezone.
export function localDate(when: Date = new Date()): string {
  return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`;
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + days));
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

// A session for a game that just finished.
export function newGameSession(game: string, when: Date = new Date()): { id: string; session: GameSession } {
  return {
    // Unique enough per user: the server keys sessions by user and id.
    id: `${when.getTime().toString(36)}-${Math.random().toString(36).slice(2, 12)}`,
    session: {
      game,
      completed_at: when.toISOString(),
      local_date: localDate(when),
      // getTimezoneOffset is minutes behind UTC (-210 in Tehran); store ahead.
      utc_offset_minutes: -when.getTimezoneOffset(),
    },
  };
}

/**
 * The streak to show: the server's latest run, extended by the games finished
 * on this phone that haven't synced yet (offline, or as a guest). A pending
 * date before the server's last day is left for the server, which recounts
 * everything once it arrives.
 */
export function computeStreak(server: ServerStreak | null, pendingDates: string[], today: string): Streak {
  const { length, lastDay, longest } = latestRun(server, pendingDates);
  const alive = lastDay !== null && lastDay >= addDays(today, -1);
  return {
    current: alive ? length : 0,
    longest,
    extendedToday: lastDay === today,
  };
}

// The latest run of days in a row (alive or not), from the server's run and
// the games not yet synced, and the longest run ever
function latestRun(server: ServerStreak | null, pendingDates: string[]): { length: number; lastDay: string | null; longest: number } {
  let length = server?.last_day ? server.length : 0;
  let lastDay = server?.last_day ?? null;
  let longest = Math.max(server?.longest ?? 0, length);

  for (const date of [...new Set(pendingDates)].sort()) {
    if (lastDay && date <= lastDay) continue;
    length = lastDay && date === addDays(lastDay, 1) ? length + 1 : 1;
    lastDay = date;
    longest = Math.max(longest, length);
  }
  return { length, lastDay, longest };
}

// A streak this long or longer gets the "streak ended" message when lost
export const LOST_STREAK_MIN_LENGTH = 2;

export type LostStreak = { length: number; lastDay: string; longest: number };

/**
 * The streak that ended, for the "your streak ended" message: the latest run
 * of days, if a whole day has passed since its last day (so it's over) and
 * it was at least LOST_STREAK_MIN_LENGTH days. null otherwise. `lastDay`
 * identifies it, so the message is shown once per lost streak.
 */
export function lostStreak(server: ServerStreak | null, pendingDates: string[], today: string): LostStreak | null {
  const { length, lastDay, longest } = latestRun(server, pendingDates);
  if (!lastDay || lastDay >= addDays(today, -1)) return null;
  if (length < LOST_STREAK_MIN_LENGTH) return null;
  return { length, lastDay, longest };
}

// The most sessions sent in one sync. The server refuses a sync with more than
// 1000, which would also hold back everything else in it, so a long queue (a
// guest who played for months before signing up) goes over several syncs.
export const SESSIONS_PER_SYNC = 500;

// The oldest SESSIONS_PER_SYNC sessions of a queue.
export function takeSyncBatch<T extends { inserts: Record<string, GameSession> }>(changes: T): T {
  const ids = Object.keys(changes.inserts);
  if (ids.length <= SESSIONS_PER_SYNC) return changes;
  const oldest = ids
    .sort((a, b) => changes.inserts[a].completed_at.localeCompare(changes.inserts[b].completed_at))
    .slice(0, SESSIONS_PER_SYNC);
  return { ...changes, inserts: Object.fromEntries(oldest.map((id) => [id, changes.inserts[id]])) };
}

// The streak reminder goes off this long before the streak would end at
// local midnight: at 22:00.
export const STREAK_REMINDER_HOUR = 22;

/**
 * When to remind the user to save their streak, or null for no reminder.
 * The reminder is scheduled ahead and cancelled as soon as a game is
 * finished, so it only goes off on a day with no finished game:
 * - extended today: tomorrow at 22:00, in case they don't play tomorrow;
 * - alive but not extended today: today at 22:00, unless that has passed;
 * - no streak: nothing to lose, so no reminder.
 * `length` is the streak that would be lost, for the message.
 */
export function streakReminder(streak: Streak, now: Date = new Date()): { at: Date; length: number } | null {
  if (streak.current === 0) return null;
  const day = now.getDate() + (streak.extendedToday ? 1 : 0);
  const at = new Date(now.getFullYear(), now.getMonth(), day, STREAK_REMINDER_HOUR, 0, 0, 0);
  if (at.getTime() <= now.getTime()) return null;
  return { at, length: streak.current };
}

// One day in the row of the last 7 days that the streak screen shows.
export type StreakDay = { date: string; label: string; played: boolean; isToday: boolean };

// What finishing a game did to the streak, for the streak screen.
export type StreakExtension = { from: number; to: number; days: StreakDay[] };

const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const weekdayLetter = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return WEEKDAY_LETTERS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
};

// The dates known to have a finished game: the server's recent days, the
// days of its latest run (for a server without recent_days) and the games
// not yet synced.
export function playedDates(server: ServerStreak | null, pendingDates: string[]): string[] {
  const dates = [...(server?.recent_days ?? []), ...pendingDates];
  if (server?.last_day) {
    for (let i = 0; i < Math.min(server.length, 14); i++) dates.push(addDays(server.last_day, -i));
  }
  return dates;
}

/**
 * What finishing a game today does, given the streak just before it: null
 * when a game was already finished today (the streak doesn't grow twice a
 * day), otherwise the count going up by one and the last 7 days ending today,
 * with today played.
 */
export function streakExtension(before: Streak, played: string[], today: string): StreakExtension | null {
  if (before.extendedToday) return null;
  const playedSet = new Set(played);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    return { date, label: weekdayLetter(date), played: date === today || playedSet.has(date), isToday: date === today };
  });
  return { from: before.current, to: before.current + 1, days };
}
