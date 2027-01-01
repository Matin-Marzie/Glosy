-- Adds to the Farsi dictionary:
--
-- - آن‌وَر (over there, the other side). Subtitles use its spoken form, اون‌وَر.
--   Only the more formal آن سو was there.
-- - چای گُذاشتَن (to make tea). Only چای and گُذاشتَن were there.
--
-- None of their translations is a word in the dictionary, so they are all plain
-- text (see 0024).
--
-- Also corrects the vowel of عَین (exactly like) to عِین.
--
-- Running it again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT v.id, v.written_form, v.part_of_speech, NULL, NULL, 3, v.level, NULL
FROM (VALUES
    (214423, 'آن‌وَر', 'adverb', 'A2'),
    (214424, 'چای گُذاشتَن', 'verb', 'A2')
) AS v (id, written_form, part_of_speech, level)
WHERE NOT EXISTS (
    SELECT 1 FROM public.words w WHERE w.language_id = 3 AND w.written_form = v.written_form
);

INSERT INTO public.word_translations (word_id, text, text_language_id)
SELECT w.id, v.text, l.id
FROM (VALUES
    ('آن‌وَر', 'en', 'over there'),
    ('آن‌وَر', 'en', 'the other side'),
    ('آن‌وَر', 'el', 'εκεί πέρα'),
    ('آن‌وَر', 'el', 'η άλλη πλευρά'),
    ('چای گُذاشتَن', 'en', 'make tea'),
    ('چای گُذاشتَن', 'el', 'φτιάχνω τσάι')
) AS v (written_form, code, text)
JOIN public.words w ON w.language_id = 3 AND w.written_form = v.written_form
JOIN public.languages l ON l.code = v.code
ON CONFLICT DO NOTHING;

UPDATE public.words SET written_form = 'عِین' WHERE id = 203605 AND written_form = 'عَین';

COMMIT;
