-- Adds کاکُل (a tuft of hair on the forehead, or a bird's crest) to the Farsi
-- dictionary; a reel subtitle uses it. Its English and Greek words aren't in the
-- dictionary, so the translations are plain text (see 0024).
--
-- Also links مَن with "me" and "my", in both directions. It only had "I", and of
-- the two only "me" led to مَن. "my" is what مَن means after a noun: کِتابِ مَن.
--
-- Running it again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT 214413, 'کاکُل', 'noun', NULL, NULL, 3, 'EX', NULL
WHERE NOT EXISTS (
    SELECT 1 FROM public.words WHERE language_id = 3 AND written_form = 'کاکُل'
);

INSERT INTO public.word_translations (word_id, text, text_language_id)
SELECT w.id, v.text, l.id
FROM (VALUES
    ('crest', 'en'),
    ('forelock', 'en'),
    ('λοφίο', 'el'),
    ('τσουλούφι', 'el')
) AS v (text, code)
JOIN public.languages l ON l.code = v.code
JOIN public.words w ON w.language_id = 3 AND w.written_form = 'کاکُل'
ON CONFLICT DO NOTHING;

WITH pairs (a, b) AS (
    SELECT w.id, other.id
    FROM (VALUES
        (432, 'me'),
        (470, 'my')
    ) AS v (other_id, other_form)
    JOIN public.words w ON w.id = 200830 AND w.written_form = 'مَن'
    JOIN public.words other ON other.id = v.other_id AND other.written_form = v.other_form
)
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT p.a, p.b, w.level FROM pairs p JOIN public.words w ON w.id = p.b
UNION ALL
SELECT p.b, p.a, w.level FROM pairs p JOIN public.words w ON w.id = p.a
ON CONFLICT DO NOTHING;

COMMIT;
