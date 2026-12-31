-- Adds تُرُب (radish) to the Farsi dictionary, which only had the small one,
-- تُربچه. A reel subtitle uses it. It is linked with "radish" in both directions;
-- ρεπάνι isn't in the dictionary, so it is plain text (see 0024).
--
-- Also links کِشیدَن with "draw" and ζωγραφίζω in both directions. It only had
-- "pull", and of the two only ζωγραφίζω led to it.
--
-- Running it again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT 214416, 'تُرُب', 'noun', NULL, NULL, 3, 'B1', NULL
WHERE NOT EXISTS (
    SELECT 1 FROM public.words WHERE language_id = 3 AND written_form = 'تُرُب'
);

WITH pairs (a, b) AS (
    SELECT w.id, other.id
    FROM (VALUES
        ('تُرُب', 9703, 'radish'),
        ('کِشیدَن', 193, 'draw'),
        ('کِشیدَن', 103061, 'ζωγραφίζω')
    ) AS v (written_form, other_id, other_form)
    JOIN public.words w ON w.language_id = 3 AND w.written_form = v.written_form
    JOIN public.words other ON other.id = v.other_id AND other.written_form = v.other_form
)
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT p.a, p.b, w.level FROM pairs p JOIN public.words w ON w.id = p.b
UNION ALL
SELECT p.b, p.a, w.level FROM pairs p JOIN public.words w ON w.id = p.a
ON CONFLICT DO NOTHING;

INSERT INTO public.word_translations (word_id, text, text_language_id)
SELECT w.id, 'ρεπάνι', l.id
FROM public.words w
JOIN public.languages l ON l.code = 'el'
WHERE w.language_id = 3 AND w.written_form = 'تُرُب'
ON CONFLICT DO NOTHING;

COMMIT;
