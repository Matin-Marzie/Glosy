-- Stores reports about profiles, for moderation. It works like reel_reports: one
-- report per (reported user, reporter), and reporting again replaces the reason
-- and the time.
--
--   reported_user_id  - whose profile was reported
--   user_id           - who reported it
--   reason            - one of REPORT_REASONS in backend/validation/ReportSchema.js
--
-- Run it before deploying the backend that writes it. Running it again changes
-- nothing.

BEGIN;

CREATE TABLE IF NOT EXISTS public.user_reports (
    id bigserial PRIMARY KEY,
    reported_user_id bigint NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    user_id bigint NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    reason text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    UNIQUE (reported_user_id, user_id)
);

COMMIT;
