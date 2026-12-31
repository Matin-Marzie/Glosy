-- Adds کاموا (knitting yarn) and پامچال (primrose) to the Farsi dictionary. A
-- reel subtitle uses each of them.
--
-- کاموا is linked with "yarn" and νήμα in both directions. The dictionary has no
-- word for primrose, so those translations are plain text (see 0024). Running it
-- again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT v.id, v.written_form, 'noun', NULL, NULL, 3, v.level, NULL
FROM (VALUES
    (214414, 'کاموا', 'B1'),
    (214415, 'پامچال', 'B2')
) AS v (id, written_form, level)
WHERE NOT EXISTS (
    SELECT 1 FROM public.words w WHERE w.language_id = 3 AND w.written_form = v.written_form
);

WITH pairs (a, b) AS (
    SELECT w.id, other.id
    FROM (VALUES
        ('کاموا', 7218, 'yarn'),
        ('کاموا', 104147, 'νήμα')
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
SELECT w.id, v.text, l.id
FROM (VALUES
    ('پامچال', 'primrose', 'en'),
    ('پامچال', 'πρίμουλα', 'el')
) AS v (written_form, text, code)
JOIN public.languages l ON l.code = v.code
JOIN public.words w ON w.language_id = 3 AND w.written_form = v.written_form
ON CONFLICT DO NOTHING;

COMMIT;
