import React, { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, BackHandler, useWindowDimensions } from 'react-native';
import { BottomSheetModal, BottomSheetView, BottomSheetBackdrop, useBottomSheetModal } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import type { BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import { ScrollView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import TouchableOpacity from '@/components/TouchableOpacity';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS, PRIMARY_COLOR, STREAK_REVIEW_WORDS } from '@/constants/App';
import { useAuth } from '@/context/AuthContext';
import { useNetwork } from '@/context/NetworkContext';
import { useStreak } from '@/context/StreakContext';
import { useProfile } from '@/context/ProfileContext';
import { getActivity } from '@/api/user';
import { guestStreakText, offlineText } from '@/components/streak/syncMessages';
import { localDate } from '@/utils/streak';
import {
  MONTH_NAMES, WEEKDAY_LABELS, activityLevel, activityStart, activityTotals, addPending, currentStreakDates, monthOf, monthWeeks,
  sameMonth, shiftMonth, streakRunsInWeek, weekColumnOf, yearMonthLabels, yearWeeks,
  type DayCounts, type Month,
} from '@/utils/activity';

// Colors for activity levels 0 (no game) to 4 (most games): PRIMARY_COLOR at
// growing strength, GitHub-style
const LEVEL_COLORS_LIGHT = ['#ebedf0', `${PRIMARY_COLOR}47`, `${PRIMARY_COLOR}80`, `${PRIMARY_COLOR}BF`, PRIMARY_COLOR];
const LEVEL_COLORS_DARK = ['#2c2c2e', `${PRIMARY_COLOR}59`, `${PRIMARY_COLOR}8C`, `${PRIMARY_COLOR}C7`, PRIMARY_COLOR];

// The current streak: a border on its days in the year view, a band joining
// its days in the month view
const STREAK_BORDER = '#FFA41B';
// Orange, close to the streak celebration's, at about two-thirds strength
const STREAK_BAND = '#FF7A00A6';
// Today's outline before a game is finished today
const TODAY_PENDING = '#FF7A00';
// How far the band reaches past the squares. Less than half the space
// between rows (MONTH_ROW_GAP), so bands in neighbouring rows stay apart.
const BAND_INSET = 2;

const PADDING = 20;
const MONTH_GAP = 6;
// Space between the month's rows: a little more than between columns, to
// keep the streak bands of neighbouring rows apart
const MONTH_ROW_GAP = 8;
const MONTH_ROWS = 6;
const YEAR_CELL = 13;
const YEAR_GAP = 3;
const YEAR_STEP = YEAR_CELL + YEAR_GAP;
const YEAR_WEEKDAY_WIDTH = 22;

// Past years, loaded from the server at most once while the app runs (a
// past year doesn't change), per account and year. The current year is kept
// on the phone instead (activityYear in StreakContext).
const loaded = new Map<string, DayCounts>();
const requests = new Map<string, Promise<DayCounts>>();

type Palette = { colors: string[]; text: string; secondary: string; isDark: boolean };

// What every view needs: colors, today, the current streak, whether today
// already extends it, and the first day to show (the arrows don't go back
// past its month or year)
type DayContext = {
  palette: Palette;
  today: string;
  streakDates: Set<string>;
  extendedToday: boolean;
  start: string;
};

/**
 * The activity heatmap: each day colored by how many games were finished
 * that day, as one month's calendar or a whole year GitHub-style, with the
 * streak above it. Opened from the 🔥 in the home header.
 */
const StreakActivitySheet = forwardRef<BottomSheetModal>((_props, ref) => {
  const isDark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();

  const renderBackdrop = useCallback((props: BottomSheetBackdropProps) => (
    <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} pressBehavior="close" opacity={0.5} />
  ), []);

  // Close on the Android hardware/gesture back button instead of navigating
  // away while the sheet is open, like the app's other sheets
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    if (!isOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (ref && 'current' in ref) ref.current?.dismiss();
      return true;
    });
    return () => sub.remove();
  }, [isOpen, ref]);

  return (
    <BottomSheetModal
      ref={ref}
      onChange={(index) => setIsOpen(index >= 0)}
      onDismiss={() => setIsOpen(false)}
      enableDynamicSizing
      enablePanDownToClose
      topInset={insets.top}
      backdropComponent={renderBackdrop}
      backgroundStyle={isDark ? { backgroundColor: DARK_COLORS.surface } : undefined}
      handleIndicatorStyle={isDark ? { backgroundColor: DARK_COLORS.border } : undefined}
    >
      <BottomSheetView style={{ paddingBottom: Math.max(28, insets.bottom + 12) }}>
        {/* Mounted while the sheet is open, so it loads fresh data each time */}
        <ActivityContent isDark={isDark} />
      </BottomSheetView>
    </BottomSheetModal>
  );
});

/**
 * Games per day in one calendar year: the server's counts plus the games on
 * this phone not yet synced. Guests only have the games on their phone.
 * - The current year is saved on the phone (activityYear): opening the sheet
 *   needs no request. Syncs add their games to it; it's loaded from the
 *   server when missing (first time, another account, a new year) and once
 *   a day, for games synced from another phone.
 * - Past years are loaded once while the app runs and kept in memory.
 * One request per account and year at a time, shared by the month and year
 * views.
 */
function useActivity(year: number) {
  const { isAuthenticated } = useAuth();
  const { userProfile } = useProfile();
  const owner = String((userProfile as { id?: number | string } | null)?.id ?? 'guest');
  const key = `${owner}:${year}`;
  const { isOnline } = useNetwork();
  const { gameSessions, activityYear, isActivityYearLoaded, saveActivityYear } = useStreak();
  const today = localDate();
  const isCurrentYear = year === Number(today.slice(0, 4));
  const saved = isCurrentYear && activityYear?.owner === owner && activityYear.year === year ? activityYear : null;
  const [past, setPast] = useState<DayCounts | undefined>(() => loaded.get(key));
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const server = isCurrentYear ? saved?.days : past;

  // Whether the server needs asking: the current year when not saved or
  // saved before today; a past year when not loaded since the app started
  const needsLoad = isCurrentYear ? !saved || saved.fetchedOn !== today : !loaded.has(key);

  useEffect(() => {
    let cancelled = false;
    if (!isCurrentYear) setPast(loaded.get(key));
    setFailed(false);
    if (!isAuthenticated || (isCurrentYear && !isActivityYearLoaded) || !needsLoad) return;
    if (!isOnline) {
      // The saved copy, if any, is still shown
      setFailed(!server);
      return;
    }

    let request = requests.get(key);
    if (!request) {
      request = getActivity(year).then(({ days }: { days: DayCounts }) => days);
      requests.set(key, request);
      request.then(
        (days) => {
          if (isCurrentYear) saveActivityYear({ owner, year, days, fetchedOn: today });
          else loaded.set(key, days);
        },
        () => {},
      ).finally(() => requests.delete(key));
    }

    setLoading(true);
    request
      .then((days) => {
        if (!cancelled && !isCurrentYear) setPast(days);
      })
      .catch(() => {
        if (!cancelled) setFailed(!server);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, isCurrentYear, needsLoad, isActivityYearLoaded, isAuthenticated, isOnline]);

  const counts = useMemo(() => addPending(
    server ?? {},
    Object.values(gameSessions.inserts).map((session) => session.local_date),
  ), [server, gameSessions]);

  return { counts, loading, failed };
}

function ActivityContent({ isDark }: { isDark: boolean }) {
  const { streak, firstGameDay, cutStreak, offlineDeadline, wordsReviewedToday } = useStreak();
  const { isAuthenticated: isSignedIn, isLoading: isAuthLoading } = useAuth();
  const { dismiss } = useBottomSheetModal();
  const createAccount = useCallback(() => {
    dismiss();
    router.push('/onboarding/register');
  }, [dismiss]);
  const { userProfile } = useProfile();
  const [view, setView] = useState<'month' | 'year'>('month');

  const palette: Palette = {
    colors: isDark ? LEVEL_COLORS_DARK : LEVEL_COLORS_LIGHT,
    text: isDark ? DARK_COLORS.text : '#222',
    secondary: isDark ? DARK_COLORS.textSecondary : '#777',
    isDark,
  };
  const today = localDate();
  const streakDates = useMemo(
    () => new Set(currentStreakDates(streak, today)),
    [streak, today],
  );
  // From when the user joined, or their first game if earlier (played as a guest)
  const joined = (userProfile as { joined_date?: string | null })?.joined_date;
  const start = activityStart(joined ? localDate(new Date(joined)) : null, firstGameDay, today);
  const ctx: DayContext = { palette, today, streakDates, extendedToday: streak.extendedToday, start };

  return (
    <View style={styles.container}>
      {/* Streak: faded grey until a game is finished today, like the header's 🔥 */}
      <View style={[styles.streakRow, !streak.extendedToday && styles.streakPending]}>
        <Text style={styles.flame}>🔥</Text>
        <Text style={[styles.streakNumber, { color: streak.extendedToday ? palette.text : palette.secondary }]}>{streak.current}</Text>
        <Text style={[styles.streakLabel, { color: streak.extendedToday ? palette.text : palette.secondary }]}>day streak</Text>
      </View>
      <Text style={[styles.best, { color: palette.secondary }, !streak.extendedToday && styles.bestWithHint]}>
        Best: {streak.longest} {streak.longest === 1 ? 'day' : 'days'}
      </Text>
      {!streak.extendedToday && (
        <Text style={styles.hint}>
          {streak.current > 0
            ? `Finish a game or review ${STREAK_REVIEW_WORDS} words today to extend your streak`
            : `Finish a game or review ${STREAK_REVIEW_WORDS} words today to start a streak`}
        </Text>
      )}
      {!streak.extendedToday && (
        <View
          style={styles.wordsRow}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Words reviewed today"
          accessibilityValue={{ min: 0, max: STREAK_REVIEW_WORDS, now: wordsReviewedToday }}
        >
          <View style={[styles.wordsTrack, { backgroundColor: palette.isDark ? '#ffffff1f' : '#00000014' }]}>
            <View style={[styles.wordsFill, { width: `${(wordsReviewedToday / STREAK_REVIEW_WORDS) * 100}%` }]} />
          </View>
          <Text style={[styles.wordsCount, { color: palette.text }]}>{wordsReviewedToday}/{STREAK_REVIEW_WORDS} words</Text>
        </View>
      )}

      {/* The 7-day sync rule, where it affects this user: guests can't
          go past 7 days, and a signed-in user offline must sync in time */}
      {!isAuthLoading && !isSignedIn && (
        <View style={[styles.notice, { backgroundColor: palette.isDark ? '#ffffff12' : '#00000008' }]}>
          <Ionicons name="person-add-outline" size={18} color={PRIMARY_COLOR} style={styles.noticeIcon} />
          <View style={styles.noticeBody}>
            <Text style={[styles.noticeText, { color: palette.text }]}>{guestStreakText(streak.current, cutStreak)}</Text>
            <TouchableOpacity onPress={createAccount} accessibilityRole="button">
              <Text style={styles.noticeAction}>Create account</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
      {!isAuthLoading && isSignedIn && offlineDeadline && (
        <View style={[styles.notice, { backgroundColor: offlineDeadline.daysLeft <= 1 ? '#FF3B3018' : '#FF7A0018' }]}>
          <Ionicons
            name="cloud-offline-outline"
            size={18}
            color={offlineDeadline.daysLeft <= 1 ? '#FF3B30' : TODAY_PENDING}
            style={styles.noticeIcon}
          />
          <Text style={[styles.noticeText, styles.noticeBody, { color: palette.text }]}>{offlineText(offlineDeadline)}</Text>
        </View>
      )}

      {/* Month | Year */}
      <View style={[styles.switch, { backgroundColor: isDark ? '#2c2c2e' : '#eef0f2' }]}>
        {(['month', 'year'] as const).map((option) => (
          <TouchableOpacity
            key={option}
            style={[styles.switchOption, view === option && styles.switchSelected]}
            onPress={() => setView(option)}
            accessibilityRole="button"
            accessibilityState={{ selected: view === option }}
          >
            <Text style={[styles.switchText, { color: view === option ? '#fff' : palette.secondary }]}>
              {option === 'month' ? 'Month' : 'Year'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {view === 'month' ? <MonthView ctx={ctx} /> : <YearView ctx={ctx} />}

      {/* Legend: the streak border, then the color scale */}
      <View style={styles.legendRow}>
        <View style={styles.legend}>
          <View style={styles.legendBand}>
            <Text style={styles.legendFlame}>🔥</Text>
          </View>
          <Text style={[styles.legendText, { color: palette.secondary }]}>Streak</Text>
        </View>
        <View style={styles.legend}>
          <Text style={[styles.legendText, { color: palette.secondary }]}>Less</Text>
          {palette.colors.map((color, i) => (
            <View key={i} style={[styles.legendCell, { backgroundColor: color }]} />
          ))}
          <Text style={[styles.legendText, { color: palette.secondary }]}>More</Text>
        </View>
      </View>
    </View>
  );
}

// A previous / title / next row, for the month and the year
function PeriodHeader({ title, loading, canGoBack, canGoForward, onBack, onForward, palette }: {
  title: string; loading: boolean; canGoBack: boolean; canGoForward: boolean;
  onBack: () => void; onForward: () => void; palette: Palette;
}) {
  return (
    <View style={styles.periodRow}>
      <TouchableOpacity onPress={onBack} disabled={!canGoBack} style={styles.arrow} accessibilityLabel="Previous">
        <Ionicons name="chevron-back" size={22} color={palette.text} style={!canGoBack && styles.disabled} />
      </TouchableOpacity>
      <View style={styles.periodTitle}>
        <Text style={[styles.periodText, { color: palette.text }]}>{title}</Text>
        {loading && <ActivityIndicator size="small" color={PRIMARY_COLOR} style={styles.spinner} />}
      </View>
      <TouchableOpacity onPress={onForward} disabled={!canGoForward} style={styles.arrow} accessibilityLabel="Next">
        <Ionicons name="chevron-forward" size={22} color={palette.text} style={!canGoForward && styles.disabled} />
      </TouchableOpacity>
    </View>
  );
}

function FailedNote({ palette }: { palette: Palette }) {
  return (
    <Text style={[styles.note, { color: palette.secondary }]}>
      Couldn't load from the server. Showing sessions finished on this phone.
    </Text>
  );
}

// A day's outline: today, before a game is finished, a dashed orange one -
// the spot the streak still needs; in the year view, days in the current
// streak a gold-orange one (the month view shows the streak as a band); else
// today's usual outline
function dayBorder(date: string, { palette, today, streakDates, extendedToday }: DayContext, width: number, streakBorder: boolean) {
  if (date === today && !extendedToday) return { borderWidth: width, borderColor: TODAY_PENDING, borderStyle: 'dashed' as const };
  if (streakBorder && streakDates.has(date)) return { borderWidth: width, borderColor: STREAK_BORDER };
  if (date === today) return { borderWidth: width, borderColor: palette.isDark ? '#fff' : '#222' };
  return null;
}

function MonthView({ ctx }: { ctx: DayContext }) {
  const { palette, today, streakDates } = ctx;
  const { width } = useWindowDimensions();
  const thisMonth = monthOf(today);
  const [month, setMonth] = useState<Month>(thisMonth);
  const { counts, loading, failed } = useActivity(month.year);

  // Always 6 rows, the most a month needs, so the sheet keeps its height
  // when changing months; shorter months get empty rows at the bottom
  const weeks = useMemo(() => {
    const rows = monthWeeks(month);
    while (rows.length < MONTH_ROWS) rows.push(Array(7).fill(null));
    return rows;
  }, [month]);
  const cellSize = Math.floor((Math.min(width, 520) - PADDING * 2 - MONTH_GAP * 6) / 7);
  const monthName = MONTH_NAMES[month.month - 1];

  return (
    <>
      <PeriodHeader
        title={`${monthName} ${month.year}`}
        loading={loading}
        canGoBack={!sameMonth(month, monthOf(ctx.start))}
        canGoForward={!sameMonth(month, thisMonth)}
        onBack={() => setMonth((m) => shiftMonth(m, -1))}
        onForward={() => setMonth((m) => shiftMonth(m, 1))}
        palette={palette}
      />

      <View style={[styles.monthGrid, { gap: MONTH_ROW_GAP }]}>
        <View style={[styles.row, { gap: MONTH_GAP }]}>
          {WEEKDAY_LABELS.map((label, i) => (
            <Text key={i} style={[styles.weekday, { width: cellSize, color: palette.secondary }]}>{label}</Text>
          ))}
        </View>
        {weeks.map((week, w) => (
          <View key={w} style={[styles.row, { gap: MONTH_GAP }]}>
            {/* A band behind each run of streak days in this row, drawn first so it's behind */}
            {streakRunsInWeek(week, streakDates).map(({ start, end }) => (
              <View
                key={`band-${start}`}
                pointerEvents="none"
                style={[styles.band, {
                  left: start * (cellSize + MONTH_GAP) - BAND_INSET,
                  width: (end - start + 1) * cellSize + (end - start) * MONTH_GAP + BAND_INSET * 2,
                  height: cellSize + BAND_INSET * 2,
                  borderRadius: 7 + BAND_INSET,
                }]}
              />
            ))}
            {week.map((date, d) => {
              if (!date) return <View key={d} style={{ width: cellSize, height: cellSize }} />;
              const count = counts[date] ?? 0;
              const level = activityLevel(count);
              const inStreak = streakDates.has(date);
              return (
                <View
                  key={d}
                  accessibilityLabel={`${monthName} ${Number(date.slice(8))}: ${count} ${count === 1 ? 'session' : 'sessions'}${inStreak ? ', part of your streak' : ''}`}
                  style={[
                    styles.monthCell,
                    { width: cellSize, height: cellSize, backgroundColor: palette.colors[level] },
                    date > today && styles.future,
                    dayBorder(date, ctx, 2, false),
                  ]}
                >
                  <Text style={[styles.dayNumber, { color: level >= 3 ? '#fff' : palette.secondary }]}>
                    {Number(date.slice(8))}
                  </Text>
                  {inStreak && <Text style={styles.dayFlame}>🔥</Text>}
                </View>
              );
            })}
          </View>
        ))}
      </View>

      {failed && <FailedNote palette={palette} />}
    </>
  );
}

function YearView({ ctx }: { ctx: DayContext }) {
  const { palette, today } = ctx;
  const thisYear = monthOf(today).year;
  const [year, setYear] = useState(thisYear);
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const { counts, loading, failed } = useActivity(year);

  const weeks = useMemo(() => yearWeeks(year), [year]);
  const labels = useMemo(() => yearMonthLabels(weeks), [weeks]);
  const totals = useMemo(() => activityTotals(counts, from, to), [counts, from, to]);

  // Open on today's week for this year, at the start for earlier years
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [viewWidth, setViewWidth] = useState(0);
  useEffect(() => {
    if (!viewWidth) return;
    const column = year === thisYear ? weekColumnOf(weeks, today) : 0;
    const x = Math.max(0, (column + 2) * YEAR_STEP - viewWidth);
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ x, animated: false }));
    // today only changes at midnight; scroll again on another year or a new width
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, viewWidth, weeks]);

  return (
    <>
      <PeriodHeader
        title={String(year)}
        loading={loading}
        canGoBack={year > monthOf(ctx.start).year}
        canGoForward={year < thisYear}
        onBack={() => setYear((y) => y - 1)}
        onForward={() => setYear((y) => y + 1)}
        palette={palette}
      />

      <Text style={[styles.totals, { color: palette.secondary }]}>
        {totals.games} {totals.games === 1 ? 'session' : 'sessions'} · {totals.activeDays} active {totals.activeDays === 1 ? 'day' : 'days'} in {year}
      </Text>

      <View style={styles.yearArea}>
        {/* Weekday labels, GitHub-style: Mon, Wed, Fri */}
        <View style={[styles.yearWeekdays, { paddingTop: 18 }]}>
          {WEEKDAY_LABELS.map((label, i) => (
            <Text key={i} style={[styles.yearWeekday, { color: palette.secondary }]}>
              {i % 2 === 0 && i < 6 ? label : ''}
            </Text>
          ))}
        </View>

        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          onLayout={(e) => setViewWidth(e.nativeEvent.layout.width)}
        >
          <View>
            {/* Month names over the column with each month's 1st */}
            <View style={{ height: 18, width: weeks.length * YEAR_STEP }}>
              {labels.map(({ column, label }) => (
                <Text key={label} style={[styles.yearMonth, { left: column * YEAR_STEP, color: palette.secondary }]}>
                  {label}
                </Text>
              ))}
            </View>

            <View style={[styles.row, { gap: YEAR_GAP }]}>
              {weeks.map((week, w) => (
                <View key={w} style={{ gap: YEAR_GAP }}>
                  {week.map((date, d) => {
                    if (!date) return <View key={d} style={styles.yearCell} />;
                    const count = counts[date] ?? 0;
                    return (
                      <View
                        key={d}
                        accessibilityLabel={`${date}: ${count} ${count === 1 ? 'session' : 'sessions'}`}
                        style={[
                          styles.yearCell,
                          { backgroundColor: palette.colors[activityLevel(count)] },
                          date > today && styles.future,
                          dayBorder(date, ctx, 1.5, true),
                        ]}
                      />
                    );
                  })}
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      </View>

      {failed && <FailedNote palette={palette} />}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: PADDING,
    paddingTop: 8,
    alignItems: 'center',
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  flame: {
    fontSize: 30,
  },
  streakNumber: {
    fontSize: 34,
    fontWeight: '800',
  },
  streakLabel: {
    fontSize: 18,
    fontWeight: '700',
  },
  best: {
    fontSize: 14,
    marginTop: 2,
    marginBottom: 14,
  },
  bestWithHint: {
    marginBottom: 4,
  },
  streakPending: {
    opacity: 0.5,
  },
  notice: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    borderRadius: 12,
    padding: 12,
    gap: 10,
    marginBottom: 14,
  },
  noticeIcon: {
    marginTop: 1,
  },
  noticeBody: {
    flex: 1,
  },
  noticeText: {
    fontSize: 13,
    lineHeight: 18,
  },
  noticeAction: {
    fontSize: 14,
    fontWeight: '700',
    color: PRIMARY_COLOR,
    marginTop: 6,
  },
  wordsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 10,
    marginBottom: 16,
  },
  wordsTrack: {
    flex: 1,
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  wordsFill: {
    height: '100%',
    borderRadius: 5,
    backgroundColor: '#FF8A00',
  },
  wordsCount: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  hint: {
    fontSize: 13,
    fontWeight: '600',
    color: TODAY_PENDING,
    marginBottom: 14,
  },
  switch: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
    marginBottom: 12,
  },
  switchOption: {
    paddingVertical: 7,
    paddingHorizontal: 26,
    borderRadius: 8,
  },
  switchSelected: {
    backgroundColor: PRIMARY_COLOR,
  },
  switchText: {
    fontSize: 14,
    fontWeight: '700',
  },
  periodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    marginBottom: 8,
  },
  arrow: {
    padding: 8,
  },
  disabled: {
    opacity: 0.3,
  },
  periodTitle: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  periodText: {
    fontSize: 17,
    fontWeight: '700',
  },
  spinner: {
    marginLeft: 8,
  },
  row: {
    flexDirection: 'row',
  },
  monthGrid: {
    alignItems: 'center',
  },
  weekday: {
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
  },
  monthCell: {
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  future: {
    opacity: 0.4,
  },
  dayNumber: {
    fontSize: 12,
    fontWeight: '600',
  },
  totals: {
    fontSize: 13,
    marginBottom: 10,
  },
  yearArea: {
    flexDirection: 'row',
    alignSelf: 'stretch',
  },
  yearWeekdays: {
    width: YEAR_WEEKDAY_WIDTH,
    gap: YEAR_GAP,
  },
  yearWeekday: {
    height: YEAR_CELL,
    fontSize: 10,
    lineHeight: YEAR_CELL,
  },
  yearMonth: {
    position: 'absolute',
    top: 0,
    fontSize: 11,
  },
  yearCell: {
    width: YEAR_CELL,
    height: YEAR_CELL,
    borderRadius: 3,
  },
  note: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 12,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    marginTop: 16,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendBand: {
    width: 26,
    height: 16,
    borderRadius: 8,
    backgroundColor: STREAK_BAND,
    borderWidth: 1.5,
    borderColor: STREAK_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendFlame: {
    fontSize: 9,
  },
  band: {
    position: 'absolute',
    top: -BAND_INSET,
    backgroundColor: STREAK_BAND,
  },
  dayFlame: {
    fontSize: 9,
    lineHeight: 11,
    marginTop: 1,
  },
  legendText: {
    fontSize: 12,
    marginHorizontal: 2,
  },
  legendCell: {
    width: 14,
    height: 14,
    borderRadius: 3,
  },
});

export default StreakActivitySheet;
