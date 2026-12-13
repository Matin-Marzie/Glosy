-- Stores every finished game session, for the daily streak. The streak is
-- never stored as a counter: it is calculated from the distinct local dates
-- in this table (see backend/models/streakModel.js), so sessions that sync
-- late, twice or from several phones can't corrupt it.
--
--   id                  - made by the app when the game finished, so a
--                         session sent again after a failed sync is stored
--                         once (primary key with user_id)
--   game                - which game, e.g. 'wordle', 'wordofwonders'
--   completed_at        - when it finished, by the phone's clock
--   local_date          - the user's calendar date at that moment, in their
--                         own timezone; the streak counts these
--   utc_offset_minutes  - the phone's UTC offset then (e.g. 210 for Tehran),
--                         so local_date can be checked against completed_at
--   received_at         - when the server got it; a session played offline
--                         arrives later than it finished
--
-- Idempotent: re-running it changes nothing.

BEGIN;

CREATE TABLE IF NOT EXISTS public.user_game_sessions (
    user_id bigint NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    id character varying(64) NOT NULL,
    game character varying(40) NOT NULL,
    completed_at timestamp with time zone NOT NULL,
    local_date date NOT NULL,
    utc_offset_minutes smallint NOT NULL
        CHECK (utc_offset_minutes BETWEEN -720 AND 840),
    received_at timestamp with time zone DEFAULT now() NOT NULL,
    PRIMARY KEY (user_id, id)
);

-- The streak query reads one user's distinct dates.
CREATE INDEX IF NOT EXISTS user_game_sessions_user_date_idx
    ON public.user_game_sessions (user_id, local_date);

COMMIT;
