-- Adds 6 words that the subtitles of the nillma_art reels use, and that the
-- Farsi dictionary didn't have.
--
-- Translations that are words in the dictionary are linked in both directions;
-- the others are plain text (see 0024).
--
-- Running it again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT v.id, v.written_form, v.part_of_speech, NULL, NULL, 3, v.level, NULL
FROM (VALUES
    (214470, 'پیله', 'noun', 'B2'),
    (214471, 'یاد دادَن', 'verb', 'A2'),
    (214472, 'قَد کِشیدَن', 'verb', 'B2'),
    (214473, 'قُربانَت', 'interjection', 'B1'),
    (214474, 'هَستی', 'noun', 'B2'),
    (214475, 'هَمه‌کَس', 'pronoun', 'A2')
) AS v (id, written_form, part_of_speech, level)
WHERE NOT EXISTS (
    SELECT 1 FROM public.words w WHERE w.language_id = 3 AND w.written_form = v.written_form
);

WITH pairs (a, b) AS (
    SELECT w.id, other.id
    FROM (VALUES
        ('یاد دادَن', 632, 'teach'),
        ('یاد دادَن', 100470, 'μαθαίνω'),
        ('یاد دادَن', 100198, 'διδάσκω'),
        ('قَد کِشیدَن', 311, 'grow'),
        ('قَد کِشیدَن', 101425, 'μεγαλώνω'),
        ('هَستی', 3037, 'existence'),
        ('هَستی', 3847, 'universe'),
        ('هَستی', 100855, 'ύπαρξη'),
        ('هَستی', 101665, 'σύμπαν'),
        ('هَمه‌کَس', 224, 'everyone'),
        ('هَمه‌کَس', 223, 'everybody')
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
    ('پیله', 'en', 'cocoon'),
    ('پیله', 'el', 'κουκούλι'),
    ('قَد کِشیدَن', 'en', 'grow up'),
    ('قُربانَت', 'en', 'bless you (affectionate)'),
    ('قُربانَت', 'el', 'να ''σαι καλά'),
    ('هَمه‌کَس', 'el', 'όλοι')
) AS v (written_form, code, text)
JOIN public.words w ON w.language_id = 3 AND w.written_form = v.written_form
JOIN public.languages l ON l.code = v.code
ON CONFLICT DO NOTHING;

COMMIT;
