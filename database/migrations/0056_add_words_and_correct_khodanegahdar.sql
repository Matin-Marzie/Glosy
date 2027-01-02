-- Adds 6 words that the subtitles of several reels use, and that the Farsi
-- dictionary didn't have, and corrects a misplaced vowel in خُدانِگَهدار.
--
-- Translations that are words in the dictionary are linked in both directions;
-- the others are plain text (see 0024).
--
-- Running it again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT v.id, v.written_form, v.part_of_speech, NULL, NULL, 3, v.level, NULL
FROM (VALUES
    (214464, 'سَرنِوِشت', 'noun', 'B1'),
    (214465, 'به سویِ', 'preposition', 'B2'),
    (214466, 'آدَمی', 'noun', 'B2'),
    (214467, 'عِزّ', 'noun', 'C1'),
    (214468, 'خُدایا', 'interjection', 'A2'),
    (214469, 'یه عالَمه', 'adverb', 'B1')
) AS v (id, written_form, part_of_speech, level)
WHERE NOT EXISTS (
    SELECT 1 FROM public.words w WHERE w.language_id = 3 AND w.written_form = v.written_form
);

WITH pairs (a, b) AS (
    SELECT w.id, other.id
    FROM (VALUES
        ('سَرنِوِشت', 12841, 'destiny'),
        ('سَرنِوِشت', 4397, 'fate'),
        ('سَرنِوِشت', 101441, 'μοίρα'),
        ('سَرنِوِشت', 106568, 'πεπρωμένο'),
        ('به سویِ', 8785, 'toward'),
        ('به سویِ', 100711, 'προς'),
        ('آدَمی', 1243, 'human'),
        ('آدَمی', 103669, 'άνθρωπος'),
        ('عِزّ', 11537, 'honor'),
        ('عِزّ', 4442, 'glory'),
        ('عِزّ', 100832, 'τιμή'),
        ('عِزّ', 101148, 'δόξα')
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
    ('آدَمی', 'en', 'human being'),
    ('خُدایا', 'en', 'oh God'),
    ('خُدایا', 'el', 'Θεέ μου'),
    ('یه عالَمه', 'en', 'loads of'),
    ('یه عالَمه', 'el', 'ένα σωρό')
) AS v (written_form, code, text)
JOIN public.words w ON w.language_id = 3 AND w.written_form = v.written_form
JOIN public.languages l ON l.code = v.code
ON CONFLICT DO NOTHING;

UPDATE public.words
SET written_form = 'خُدانِگَهدار'
WHERE id = 204021 AND written_form = 'خُداِنگَهدار';

COMMIT;
