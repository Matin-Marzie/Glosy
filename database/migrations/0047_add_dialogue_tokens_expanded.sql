-- Lets a reel's creator write the full form of a subtitle word, e.g.
-- "بَرایِ مَن" for "بَرام". It's shown when a viewer taps the word.
--
-- NULL means that the creator didn't touch it, so the word keeps the one
-- scripts/reels/backfill_tokens.py found, if any. An empty text means that the
-- creator removed it.
--
-- Run this before deploying the reels-service, and before running the
-- backfill_tokens.py, that read this column. Running it again changes nothing.

BEGIN;

ALTER TABLE public.dialogue_tokens
    ADD COLUMN IF NOT EXISTS expanded text;

COMMIT;
