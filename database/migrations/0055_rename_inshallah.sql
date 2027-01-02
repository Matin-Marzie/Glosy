-- Writes اِنشالّله as اِنشااَللّه.
--
-- Running it again changes nothing.

BEGIN;

UPDATE public.words
SET written_form = 'اِنشااَللّه'
WHERE id = 214418 AND written_form = 'اِنشالّله';

COMMIT;
