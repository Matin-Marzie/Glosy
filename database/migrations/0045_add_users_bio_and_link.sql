-- Adds the bio and the link users can write on their profile. Both are public,
-- and NULL while the user hasn't added them.
--
-- Run it before deploying the backend that reads them. Running it again changes
-- nothing.

BEGIN;

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS bio character varying(150),
    ADD COLUMN IF NOT EXISTS link character varying(200);

COMMIT;
