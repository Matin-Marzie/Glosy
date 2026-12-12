// Activity heatmap logic (a month calendar of finished games per day), free
// of React so it can be tested on its own. Dates are 'YYYY-MM-DD' strings in
// the user's own timezone, like the streak's.

import { addDays } from './streak';

// Finished games per date
export type DayCounts = Record<string, number>;

// Weeks start on Monday
export const WEEKDAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

const pad = (n: number) => String(n).padStart(2, '0');

// A month as { year, month } with month 1-12
export type Month = { year: number; month: number };

export const monthOf = (date: string): Month => {
  const [year, month] = date.split('-').map(Number);
  return { year, month };
};

export const shiftMonth = ({ year, month }: Month, by: number): Month => {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
};

export const sameMonth = (a: Month, b: Month) => a.year === b.year && a.month === b.month;

// The first and last date of a month
export function monthRange({ year, month }: Month): { from: string; to: string } {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(lastDay)}` };
}

/**
 * The month as calendar rows of 7 (Monday first). Days outside the month,
 * padding the first and last week, are null.
 */
export function monthWeeks(month: Month): (string | null)[][] {
  const { from, to } = monthRange(month);
  const [y, m, d] = from.split('-').map(Number);
  const mondayOffset = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = Array(mondayOffset).fill(null);
  for (let date = from; date <= to; date = addDays(date, 1)) cells.push(date);
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

// Color strength for a number of games: 0 (none) to 4 (most)
export function activityLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  return 4;
}

// The server's counts plus the games on this phone that haven't synced yet
export function addPending(server: DayCounts, pendingDates: string[]): DayCounts {
  const counts = { ...server };
  for (const date of pendingDates) counts[date] = (counts[date] ?? 0) + 1;
  return counts;
}

export const SHORT_MONTH_NAMES = MONTH_NAMES.map((name) => name.slice(0, 3));

/**
 * A year as columns of weeks, GitHub-style: each column is one week, Monday
 * at the top. Days outside the year, padding the first and last week, are
 * null.
 */
export function yearWeeks(year: number): (string | null)[][] {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const mondayOffset = (new Date(Date.UTC(year, 0, 1)).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = Array(mondayOffset).fill(null);
  for (let date = first; date <= last; date = addDays(date, 1)) cells.push(date);
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

// Where each month's name goes above the year's columns: the first column
// holding that month's 1st day.
export function yearMonthLabels(weeks: (string | null)[][]): { column: number; label: string }[] {
  const labels: { column: number; label: string }[] = [];
  weeks.forEach((week, column) => {
    const firstOfMonth = week.find((date) => date?.endsWith('-01'));
    if (firstOfMonth) labels.push({ column, label: SHORT_MONTH_NAMES[Number(firstOfMonth.slice(5, 7)) - 1] });
  });
  return labels;
}

// The column a date is in, for scrolling the year to it
export const weekColumnOf = (weeks: (string | null)[][], date: string) =>
  weeks.findIndex((week) => week.includes(date));

// Total games and days with a game, from `from` to `to`
export function activityTotals(counts: DayCounts, from: string, to: string): { games: number; activeDays: number } {
  let games = 0;
  let activeDays = 0;
  for (const [date, count] of Object.entries(counts)) {
    if (date < from || date > to || count <= 0) continue;
    games += count;
    activeDays += 1;
  }
  return { games, activeDays };
}

/**
 * The dates of the current streak, oldest first: `current` days in a row,
 * ending today if a game was finished today, otherwise yesterday (the
 * streak is still alive until today ends). Empty without a streak.
 */
export function currentStreakDates(streak: { current: number; extendedToday: boolean }, today: string): string[] {
  if (streak.current <= 0) return [];
  const last = streak.extendedToday ? today : addDays(today, -1);
  return Array.from({ length: streak.current }, (_, i) => addDays(last, i - streak.current + 1));
}

/**
 * The runs of streak days within one calendar row, as column ranges
 * ({ start, end }, both included), for drawing one band behind each run.
 * A streak crossing into the next week becomes one run per row.
 */
export function streakRunsInWeek(week: (string | null)[], streakDates: Set<string>): { start: number; end: number }[] {
  const runs: { start: number; end: number }[] = [];
  week.forEach((date, column) => {
    if (!date || !streakDates.has(date)) return;
    const last = runs[runs.length - 1];
    if (last && last.end === column - 1) last.end = column;
    else runs.push({ start: column, end: column });
  });
  return runs;
}

// Games are only accepted from this date (see the backend's gameSessions.js)
export const EARLIEST_ACTIVITY_DATE = '2024-01-01';

/**
 * Where the heatmap starts: the earlier of the day the user joined and their
 * first finished game, which can be before joining (games played as a guest,
 * then signing up). Never before EARLIEST_ACTIVITY_DATE or after today;
 * today when neither is known.
 */
export function activityStart(joinedDate: string | null, firstGameDate: string | null, today: string): string {
  const known = [joinedDate, firstGameDate].filter((date): date is string => !!date);
  if (known.length === 0) return today;
  const earliest = known.sort()[0];
  if (earliest < EARLIEST_ACTIVITY_DATE) return EARLIEST_ACTIVITY_DATE;
  return earliest > today ? today : earliest;
}
