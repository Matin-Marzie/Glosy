-- Moves "extracurricular" from B2 to C1. No links lead to it, so only the word
-- itself changes. Running it again changes nothing.

BEGIN;

UPDATE public.words SET level = 'C1'
WHERE id = 13635 AND language_id = 1 AND written_form = 'extracurricular' AND level = 'B2';

COMMIT;
