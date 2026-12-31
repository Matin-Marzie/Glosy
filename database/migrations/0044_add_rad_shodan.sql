-- Adds رَد شُدَن (to pass, to cross) to the Farsi dictionary, which only had
-- رَد کَردَن. Two reel subtitles use it. It is linked with "pass", "cross" and
-- περνάω in both directions. Running it again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT 214417, 'رَد شُدَن', 'verb', NULL, NULL, 3, 'A2', NULL
WHERE NOT EXISTS (
    SELECT 1 FROM public.words WHERE language_id = 3 AND written_form = 'رَد شُدَن'
);

WITH pairs (a, b) AS (
    SELECT w.id, other.id
    FROM (VALUES
        (1418, 'pass'),
        (8352, 'cross'),
        (100642, 'περνάω, περνώ')
    ) AS v (other_id, other_form)
    JOIN public.words w ON w.language_id = 3 AND w.written_form = 'رَد شُدَن'
    JOIN public.words other ON other.id = v.other_id AND other.written_form = v.other_form
)
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT p.a, p.b, w.level FROM pairs p JOIN public.words w ON w.id = p.b
UNION ALL
SELECT p.b, p.a, w.level FROM pairs p JOIN public.words w ON w.id = p.a
ON CONFLICT DO NOTHING;

COMMIT;
