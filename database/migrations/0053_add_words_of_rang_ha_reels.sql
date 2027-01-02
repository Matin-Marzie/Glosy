-- Adds 9 words that the subtitles of the rang_ha reels use, and that the Farsi
-- dictionary didn't have.
--
-- Translations that are words in the dictionary are linked in both directions;
-- the others are plain text (see 0024).
--
-- Running it again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT v.id, v.written_form, v.part_of_speech, NULL, NULL, 3, v.level, NULL
FROM (VALUES
    (214455, 'توت', 'noun', 'A2'),
    (214456, 'گوجه‌سَبز', 'noun', 'B1'),
    (214457, 'شُله‌زَرد', 'noun', 'B2'),
    (214458, 'زَرده', 'noun', 'B1'),
    (214459, 'کوزه', 'noun', 'B1'),
    (214460, 'مِدادتَراش', 'noun', 'A2'),
    (214461, 'نارِنج', 'noun', 'B1'),
    (214462, 'عَقرَبه', 'noun', 'B1'),
    (214463, 'عابِررو', 'noun', 'B1')
) AS v (id, written_form, part_of_speech, level)
WHERE NOT EXISTS (
    SELECT 1 FROM public.words w WHERE w.language_id = 3 AND w.written_form = v.written_form
);

WITH pairs (a, b) AS (
    SELECT w.id, other.id
    FROM (VALUES
        ('زَرده', 131055, 'κρόκος'),
        ('کوزه', 7379, 'pitcher'),
        ('کوزه', 105883, 'κανάτα'),
        ('مِدادتَراش', 7280, 'sharpener'),
        ('مِدادتَراش', 120042, 'ξύστρα'),
        ('عَقرَبه', 101102, 'δείκτης')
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
    ('توت', 'en', 'mulberry'),
    ('توت', 'el', 'μούρο'),
    ('گوجه‌سَبز', 'en', 'green plum'),
    ('گوجه‌سَبز', 'el', 'πράσινο κορόμηλο'),
    ('شُله‌زَرد', 'en', 'saffron rice pudding'),
    ('شُله‌زَرد', 'el', 'ρυζόγαλο με σαφράν'),
    ('زَرده', 'en', 'egg yolk'),
    ('کوزه', 'en', 'jug'),
    ('کوزه', 'el', 'στάμνα'),
    ('مِدادتَراش', 'en', 'pencil sharpener'),
    ('نارِنج', 'en', 'bitter orange'),
    ('نارِنج', 'el', 'νεράντζι'),
    ('عَقرَبه', 'en', 'hand (of a clock)'),
    ('عابِررو', 'en', 'crosswalk'),
    ('عابِررو', 'el', 'διάβαση πεζών')
) AS v (written_form, code, text)
JOIN public.words w ON w.language_id = 3 AND w.written_form = v.written_form
JOIN public.languages l ON l.code = v.code
ON CONFLICT DO NOTHING;

COMMIT;
