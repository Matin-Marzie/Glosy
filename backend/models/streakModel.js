import pool from "../config/db.js";

// A game counts toward the streak only if the server received it within this
// many days of the date it was played, that day included (played on a Monday,
// it must arrive by Sunday). Measured with the server's own clock
// (received_at), so a phone set back in time can't invent a long past streak:
// a signed-in user offline longer than this loses the oldest days, and a
// guest's games carry over to their new account for at most this many days.
// The app applies the same rule to its unsynced games (STREAK_SYNC_DAYS in
// frontend/utils/streak.ts); keep the two equal.
export const STREAK_SYNC_DAYS = 7;

const streakModel = {

    // Stores finished game sessions. A session already stored (same id, sent
    // again after a failed sync) is skipped. Returns the ids stored now.
    async addSessions(user_id, sessions) {
        if (sessions.length === 0) return [];
        const query = `
            INSERT INTO user_game_sessions (user_id, id, game, completed_at, local_date, utc_offset_minutes)
            SELECT $1, s.id, s.game, s.completed_at, s.local_date, s.utc_offset_minutes
            FROM UNNEST($2::varchar[], $3::varchar[], $4::timestamptz[], $5::date[], $6::smallint[])
                AS s(id, game, completed_at, local_date, utc_offset_minutes)
            ON CONFLICT (user_id, id) DO NOTHING
            RETURNING id
        `;
        const result = await pool.query(query, [
            user_id,
            sessions.map((s) => s.id),
            sessions.map((s) => s.game),
            sessions.map((s) => s.completed_at),
            sessions.map((s) => s.local_date),
            sessions.map((s) => s.utc_offset_minutes),
        ]);
        return result.rows.map((row) => row.id);
    },

    // The user's streak, from the distinct local dates they finished a game
    // (only games that arrived within STREAK_SYNC_DAYS; recent_days and
    // first_day count every game, as the activity heatmap does):
    //   length   - days in a row in the latest run, ending at last_day
    //   last_day - the latest date with a finished game (YYYY-MM-DD), or null
    //   longest  - the longest run ever
    //   first_day - the date of the first finished game ever (YYYY-MM-DD),
    //              or null; the activity heatmap starts there if it's before
    //              the account was created (games played as a guest)
    //   recent_days - the dates with a finished game in the last two weeks,
    //              e.g. for a row of this week's days; more than a week, so
    //              any timezone's "last 7 days" is covered
    //   current  - length while the run is alive, else 0. Alive means last_day
    //              is the user's today or yesterday, with "today" taken in the
    //              timezone of their latest game. It's for showing the streak
    //              to other people; the user's own app works it out from its
    //              own clock instead, which also knows about unsynced games.
    // Consecutive dates minus their row number give the same value, so each
    // run of days in a row is one group ("gaps and islands").
    async getStreak(user_id) {
        const query = `
            WITH days AS (
                SELECT DISTINCT local_date AS day
                FROM user_game_sessions
                WHERE user_id = $1
            ),
            -- The dates that count: received by the user's own date
            -- (received_at in the session's timezone) no later than
            -- STREAK_SYNC_DAYS - 1 days after the date played
            streak_days AS (
                SELECT DISTINCT local_date AS day
                FROM user_game_sessions
                WHERE user_id = $1
                  AND local_date >= (received_at AT TIME ZONE 'UTC'
                        + make_interval(mins => utc_offset_minutes::int))::date - ($2::int - 1)
            ),
            runs AS (
                SELECT MAX(day) AS last_day, COUNT(*)::int AS length
                FROM (SELECT day, day - (ROW_NUMBER() OVER (ORDER BY day))::int AS run FROM streak_days) grouped
                GROUP BY run
            ),
            latest AS (
                SELECT last_day, length FROM runs ORDER BY last_day DESC LIMIT 1
            ),
            user_today AS (
                SELECT (now() AT TIME ZONE 'UTC' + make_interval(mins => utc_offset_minutes::int))::date AS day
                FROM user_game_sessions
                WHERE user_id = $1
                ORDER BY completed_at DESC
                LIMIT 1
            )
            SELECT
                latest.length,
                to_char(latest.last_day, 'YYYY-MM-DD') AS last_day,
                (SELECT COALESCE(MAX(length), 0) FROM runs) AS longest,
                CASE WHEN latest.last_day >= user_today.day - 1 THEN latest.length ELSE 0 END AS current,
                (SELECT COALESCE(array_agg(to_char(day, 'YYYY-MM-DD') ORDER BY day), '{}')
                 FROM days WHERE day >= CURRENT_DATE - 14) AS recent_days,
                (SELECT to_char(MIN(day), 'YYYY-MM-DD') FROM days) AS first_day
            FROM (SELECT 1) AS one
            LEFT JOIN latest ON true
            LEFT JOIN user_today ON true
        `;
        const { rows: [row] } = await pool.query(query, [user_id, STREAK_SYNC_DAYS]);
        return {
            length: row.length ?? 0,
            last_day: row.last_day ?? null,
            longest: row.longest,
            current: row.current ?? 0,
            recent_days: row.recent_days,
            first_day: row.first_day,
        };
    },

    // Finished games per local date from `from` to `to` (YYYY-MM-DD, both
    // included), for the activity heatmap: { 'YYYY-MM-DD': count }, with
    // days without a game left out.
    async getActivity(user_id, from, to) {
        const query = `
            SELECT to_char(local_date, 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
            FROM user_game_sessions
            WHERE user_id = $1 AND local_date BETWEEN $2 AND $3
            GROUP BY local_date
        `;
        const { rows } = await pool.query(query, [user_id, from, to]);
        return Object.fromEntries(rows.map((row) => [row.day, row.count]));
    },
};

export default streakModel;
