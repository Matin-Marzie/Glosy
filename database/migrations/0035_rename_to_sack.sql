-- Renames "to sack" to "sack", so that searching for "sack" finds it. Its
-- translations are linked by id, so they stay as they are. Running it again
-- changes nothing.

BEGIN;

UPDATE public.words SET written_form = 'sack'
WHERE id = 13648 AND language_id = 1 AND written_form = 'to sack';

COMMIT;
