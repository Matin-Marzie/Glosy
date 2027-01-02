-- Corrects the translations of عاشِق بودَن. It was linked to "be" and είμαι,
-- because "be in love" had been cut to its first word. It now has "be in love"
-- and "in love", and the same in Greek.
--
-- Running it again changes nothing.

BEGIN;

DELETE FROM public.word_translations t
USING public.words fa, public.words other
WHERE fa.id = 200763 AND fa.written_form = 'عاشِق بودَن'
  AND (other.id, other.written_form) IN ((87, 'be'), (100237, 'είμαι'))
  AND ((t.word_id = fa.id AND t.translation_word_id = other.id)
    OR (t.word_id = other.id AND t.translation_word_id = fa.id));

WITH pairs (a, b) AS (
    SELECT fa.id, other.id
    FROM public.words fa, public.words other
    WHERE fa.id = 200763 AND fa.written_form = 'عاشِق بودَن'
      AND (other.id, other.written_form) IN ((8035, 'in love'), (105640, 'ερωτευμένος'))
)
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT p.a, p.b, w.level FROM pairs p JOIN public.words w ON w.id = p.b
UNION ALL
SELECT p.b, p.a, w.level FROM pairs p JOIN public.words w ON w.id = p.a
ON CONFLICT DO NOTHING;

INSERT INTO public.word_translations (word_id, text, text_language_id)
SELECT w.id, v.text, l.id
FROM (VALUES
    ('en', 'be in love'),
    ('el', 'είμαι ερωτευμένος')
) AS v (code, text)
JOIN public.words w ON w.id = 200763 AND w.written_form = 'عاشِق بودَن'
JOIN public.languages l ON l.code = v.code
ON CONFLICT DO NOTHING;

COMMIT;
