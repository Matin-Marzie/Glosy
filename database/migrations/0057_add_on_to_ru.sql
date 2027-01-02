-- Adds "on" to رو, which only had "face" and πρόσωπο.
--
-- Running it again changes nothing.

BEGIN;

WITH pairs (a, b) AS (
    SELECT fa.id, en.id
    FROM public.words fa, public.words en
    WHERE fa.id = 203257 AND fa.written_form = 'رو'
      AND en.id = 507 AND en.written_form = 'on'
)
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT p.a, p.b, w.level FROM pairs p JOIN public.words w ON w.id = p.b
UNION ALL
SELECT p.b, p.a, w.level FROM pairs p JOIN public.words w ON w.id = p.a
ON CONFLICT DO NOTHING;

COMMIT;
