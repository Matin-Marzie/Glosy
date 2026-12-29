-- Adds بَه‌بَه ("yum!", "how lovely!") to the Farsi dictionary. Three reel
-- subtitles use it, and it had nothing to link to.
--
-- Its translations are phrases, not words to learn, so they are plain text
-- (see 0024). Running it again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT 214396, 'بَه‌بَه', 'interjection', NULL, NULL, 3, 'A2', NULL
WHERE NOT EXISTS (
    SELECT 1 FROM public.words WHERE language_id = 3 AND written_form = 'بَه‌بَه'
);

INSERT INTO public.word_translations (word_id, text, text_language_id)
SELECT w.id, v.text, l.id
FROM (VALUES
    ('yum!', 'en'),
    ('how lovely!', 'en'),
    ('μπράβο!', 'el'),
    ('τι ωραία!', 'el')
) AS v (text, code)
JOIN public.languages l ON l.code = v.code
JOIN public.words w ON w.language_id = 3 AND w.written_form = 'بَه‌بَه'
ON CONFLICT DO NOTHING;

COMMIT;
