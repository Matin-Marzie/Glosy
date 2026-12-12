import Joi from 'joi';

// One finished game session, as the app records it.
const SessionSchema = Joi.object({
  game: Joi.string().pattern(/^[a-z0-9_]{1,40}$/).required(),
  completed_at: Joi.date().iso().required(),
  local_date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
  utc_offset_minutes: Joi.number().integer().min(-720).max(840).required(),
});

const SESSION_ID = /^[A-Za-z0-9-]{8,64}$/;

// A phone's clock can be a little ahead of the server's.
const CLOCK_SKEW_MS = 10 * 60 * 1000;
// Older dates are a broken clock or a bad record, not a real session.
const EARLIEST_DATE = '2024-01-01';

const pad = (n) => String(n).padStart(2, '0');
const toDate = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

// The calendar date at `instant` for someone at `offsetMinutes` from UTC.
const localDateAt = (instant, offsetMinutes) => toDate(new Date(instant.getTime() + offsetMinutes * 60000));

/**
 * Splits the sessions the app sent ({ [id]: session }) into the ones to store
 * and the ids to drop. A session is dropped, on its own, when it is malformed,
 * finished in the future, or its local_date doesn't match completed_at and
 * utc_offset_minutes. Dropping instead of failing keeps one bad session from
 * blocking every later sync of the same phone.
 *
 * Dates in the past are accepted, however old (from EARLIEST_DATE), so games
 * played offline, or as a guest before signing up, count when they arrive.
 */
export function checkSessions(sessionsById, now = new Date()) {
  const valid = [];
  const rejected = [];

  for (const [id, raw] of Object.entries(sessionsById ?? {})) {
    const { error, value } = SessionSchema.validate(raw);
    const ok = !error
      && SESSION_ID.test(id)
      && value.completed_at.getTime() <= now.getTime() + CLOCK_SKEW_MS
      && value.local_date >= EARLIEST_DATE
      && value.local_date === localDateAt(value.completed_at, value.utc_offset_minutes);

    if (ok) valid.push({ id, ...value });
    else rejected.push(id);
  }

  return { valid, rejected };
}
