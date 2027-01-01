-- Adds to the dictionary:
--
-- - اِنشالّله (God willing). Only the spoken form, ایشالا, was there.
-- - کِی (when). Only کی (who) was there, without the vowel.
-- - را, the direct object marker. It has no translation, so it gets a short
--   explanation as plain text (see 0024).
-- - Greek πάμε (let's go). Only πάω and πηγαίνω were there. None of its
--   translations is a word in the dictionary, so they are all plain text.
--
-- Two existing words get meanings they were missing. They could only be found
-- from the other language:
--
-- - دیگَر had "other" and άλλος. Now also "another", "else", "anymore", πια and
--   πλέον.
-- - دَر had "door" and πόρτα. Now also "at", "in", σε and μέσα.
--
-- Words that are in the dictionary are linked in both directions.
--
-- Also writes the weekdays with a semi-space, like سِه‌شَنبه already was:
-- یِک‌شَنبه, دو‌شَنبه, چَهار‌شَنبه, پَنج‌شَنبه.
--
-- Running it again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT v.id, v.written_form, v.part_of_speech, NULL, NULL, v.language_id, v.level, NULL
FROM (VALUES
    (214418, 'اِنشالّله', 'interjection', 3, 'A2'),
    (214419, 'کِی', 'adverb', 3, 'A1'),
    (214420, 'را', 'particle', 3, 'A1'),
    (185062, 'πάμε', 'v', 2, 'A1')
) AS v (id, written_form, part_of_speech, language_id, level)
WHERE NOT EXISTS (
    SELECT 1 FROM public.words w WHERE w.language_id = v.language_id AND w.written_form = v.written_form
);

WITH pairs (a, b) AS (
    SELECT w.id, other.id
    FROM (VALUES
        ('اِنشالّله', 7442, 'Inshallah'),
        ('اِنشالّله', 122006, 'Θεού θέλοντος'),
        ('کِی', 739, 'when'),
        ('کِی', 100688, 'πότε'),
        ('دیگَر', 54, 'another'),
        ('دیگَر', 213, 'else'),
        ('دیگَر', 8910, 'anymore'),
        ('دیگَر', 100648, 'πια'),
        ('دیگَر', 100657, 'πλέον'),
        ('دَر', 71, 'at'),
        ('دَر', 361, 'in'),
        ('دَر', 100736, 'σε'),
        ('دَر', 100490, 'μέσα')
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
    (3, 'را', 'en', '(marks the direct object)'),
    (3, 'را', 'el', '(δείχνει το άμεσο αντικείμενο)'),
    (2, 'πάμε', 'en', 'let''s go'),
    (2, 'πάμε', 'en', 'we go'),
    (2, 'πάμε', 'fa', 'بِریم'),
    (2, 'πάμε', 'ru', 'пойдём'),
    (2, 'πάμε', 'ru', 'идём')
) AS v (language_id, written_form, code, text)
JOIN public.words w ON w.language_id = v.language_id AND w.written_form = v.written_form
JOIN public.languages l ON l.code = v.code
ON CONFLICT DO NOTHING;

UPDATE public.words w
SET written_form = v.new_form
FROM (VALUES
    (201087, 'یِکشَنبه', 'یِک‌شَنبه'),
    (203844, 'دوشَنبه', 'دو‌شَنبه'),
    (204190, 'چَهارشَنبه', 'چَهار‌شَنبه'),
    (204570, 'پَنجشَنبه', 'پَنج‌شَنبه')
) AS v (id, old_form, new_form)
WHERE w.id = v.id AND w.written_form = v.old_form;

COMMIT;
