-- Corrects the English translation of خَبَردار. It was linked to "be", because
-- the meaning "be aware" had been cut to its first word. It is now "aware", and
-- "at attention", the command.
--
-- Running it again changes nothing.

BEGIN;

DELETE FROM public.word_translations t
USING public.words fa, public.words en
WHERE fa.id = 202205 AND fa.written_form = 'خَبَردار'
  AND en.id = 87 AND en.written_form = 'be'
  AND ((t.word_id = fa.id AND t.translation_word_id = en.id)
    OR (t.word_id = en.id AND t.translation_word_id = fa.id));

WITH pairs (a, b) AS (
    SELECT fa.id, en.id
    FROM public.words fa, public.words en
    WHERE fa.id = 202205 AND fa.written_form = 'خَبَردار'
      AND en.id = 1829 AND en.written_form = 'aware'
)
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT p.a, p.b, w.level FROM pairs p JOIN public.words w ON w.id = p.b
UNION ALL
SELECT p.b, p.a, w.level FROM pairs p JOIN public.words w ON w.id = p.a
ON CONFLICT DO NOTHING;

INSERT INTO public.word_translations (word_id, text, text_language_id)
SELECT w.id, 'at attention', l.id
FROM public.words w
JOIN public.languages l ON l.code = 'en'
WHERE w.id = 202205 AND w.written_form = 'خَبَردار'
ON CONFLICT DO NOTHING;

COMMIT;
