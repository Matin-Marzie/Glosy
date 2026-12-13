// The words explaining the streak's 7-day sync rule (see STREAK_SYNC_DAYS in
// utils/streak.ts), shared by the activity sheet, the streak celebration and
// the "streak ended" message, so they always say the same thing.
import { STREAK_SYNC_DAYS, type CutStreak } from '@/utils/streak';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "Saturday 19 Dec" for a YYYY-MM-DD date
export function dayAndDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MONTHS[m - 1]}`;
}

// "today", "by tomorrow, Monday 14 Dec" or "by Saturday 19 Dec"
export function deadlineWords(deadline: string, daysLeft: number): string {
  if (daysLeft <= 0) return 'today';
  if (daysLeft === 1) return `by tomorrow, ${dayAndDate(deadline)}`;
  return `by ${dayAndDate(deadline)}`;
}

// For a guest: their streak can't grow past STREAK_SYNC_DAYS without an account
export function guestStreakText(current: number, cut: CutStreak | null): string {
  if (cut) {
    return `You've played ${cut.length} days in a row, but as a guest your streak can only count the last ${STREAK_SYNC_DAYS}. Create an account to keep it growing.`;
  }
  if (current >= STREAK_SYNC_DAYS) {
    return `As a guest, your streak can't go past ${STREAK_SYNC_DAYS} days. Create an account to keep it growing.`;
  }
  return `As a guest, your streak can grow up to ${STREAK_SYNC_DAYS} days. Create an account to keep it growing after that.`;
}

// For a signed-in user offline since before today
export function offlineText({ deadline, daysLeft }: { deadline: string; daysLeft: number }): string {
  const when = deadlineWords(deadline, daysLeft);
  return `You're offline. If you don't connect to the internet ${when}, you will lose your streak.`;
}

// The "streak ended" message's explanation, for a signed-in user whose
// streak was lost to being offline too long
// (no mention of games: they won't always be the only way to extend a streak)
export const OFFLINE_LOST_TEXT =
  `You were offline for more than ${STREAK_SYNC_DAYS} days, and a day counts for your streak only if it's synced within ${STREAK_SYNC_DAYS} days. Connect to the internet at least once a week to keep your streak safe.`;
