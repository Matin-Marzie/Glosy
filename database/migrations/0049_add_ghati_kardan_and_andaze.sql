-- Adds two words that reel subtitles use to the Farsi dictionary:
--
-- - قاطی کَردَن (to mix up, to confuse).
-- - اَندازه (size). Only اَندازه گِرِفتَن and اَندازه‌گیری were there.
--
-- Also links بُلَند with "long" and μακρύς. It had "high", "loud", δυνατός and
-- ψηλά; "long" and μακρύς only led to it, not back.
--
-- Words that are in the dictionary are linked in both directions; "mix up" isn't
-- in it, so it is plain text (see 0024). Running it again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT v.id, v.written_form, v.part_of_speech, NULL, NULL, 3, v.level, NULL
FROM (VALUES
    (214421, 'قاطی کَردَن', 'verb', 'B1'),
    (214422, 'اَندازه', 'noun', 'A2')
) AS v (id, written_form, part_of_speech, level)
WHERE NOT EXISTS (
    SELECT 1 FROM public.words w WHERE w.language_id = 3 AND w.written_form = v.written_form
);

WITH pairs (a, b) AS (
    SELECT w.id, other.id
    FROM (VALUES
        ('قاطی کَردَن', 1923, 'confuse'),
        ('قاطی کَردَن', 8816, 'mix'),
        ('قاطی کَردَن', 102344, 'μπερδεύω'),
        ('قاطی کَردَن', 101857, 'ανακατεύω'),
        ('اَندازه', 1599, 'size'),
        ('اَندازه', 100481, 'μέγεθος'),
        ('بُلَند', 413, 'long'),
        ('بُلَند', 101420, 'μακρύς')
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
SELECT w.id, 'mix up', l.id
FROM public.words w
JOIN public.languages l ON l.code = 'en'
WHERE w.language_id = 3 AND w.written_form = 'قاطی کَردَن'
ON CONFLICT DO NOTHING;

COMMIT;
