-- Adds seven Farsi words that were missing from the dictionary.
--
-- Where the English or Greek word is in the dictionary, the two are linked in
-- both directions. Where it isn't ("backgammon", "τάβλι"), the translation is
-- plain text (see 0024).
--
-- Also moves یِن (yen) from B1 to EX: a foreign currency isn't a word most
-- learners need. Its English and Greek words keep their level.
--
-- Running it again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT v.id, v.written_form, v.part_of_speech, NULL, NULL, 3, v.level, NULL
FROM (VALUES
    (214397, 'جوب', 'noun', 'B1'),
    (214398, 'شُنود', 'noun', 'C1'),
    (214399, 'جیش', 'noun', 'B1'),
    (214400, 'گود', 'adjective', 'B1'),
    (214401, 'جَنب', 'preposition', 'B1'),
    (214402, 'کَندو', 'noun', 'B2'),
    (214403, 'تَخته‌نَرد', 'noun', 'EX')
) AS v (id, written_form, part_of_speech, level)
WHERE NOT EXISTS (
    SELECT 1 FROM public.words w WHERE w.language_id = 3 AND w.written_form = v.written_form
);

-- Translations that are words of the dictionary, in both directions
WITH pairs (a, b) AS (
    SELECT w.id, other.id
    FROM (VALUES
        ('جوب', 13041, 'gutter'),
        ('گود', 1063, 'deep'),
        ('گود', 100129, 'βαθύς'),
        ('جَنب', 480, 'next to'),
        ('جَنب', 100208, 'δίπλα')
    ) AS v (written_form, other_id, other_form)
    JOIN public.words w ON w.language_id = 3 AND w.written_form = v.written_form
    JOIN public.words other ON other.id = v.other_id AND other.written_form = v.other_form
)
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT p.a, p.b, w.level FROM pairs p JOIN public.words w ON w.id = p.b
UNION ALL
SELECT p.b, p.a, w.level FROM pairs p JOIN public.words w ON w.id = p.a
ON CONFLICT DO NOTHING;

-- Translations that aren't in the dictionary
INSERT INTO public.word_translations (word_id, text, text_language_id)
SELECT w.id, v.text, l.id
FROM (VALUES
    ('جوب', 'χαντάκι', 'el'),
    ('شُنود', 'eavesdropping', 'en'),
    ('شُنود', 'wiretapping', 'en'),
    ('شُنود', 'υποκλοπή', 'el'),
    ('جیش', 'pee', 'en'),
    ('جیش', 'πιπί', 'el'),
    ('کَندو', 'beehive', 'en'),
    ('کَندو', 'κυψέλη', 'el'),
    ('تَخته‌نَرد', 'backgammon', 'en'),
    ('تَخته‌نَرد', 'τάβλι', 'el')
) AS v (written_form, text, code)
JOIN public.languages l ON l.code = v.code
JOIN public.words w ON w.language_id = 3 AND w.written_form = v.written_form
ON CONFLICT DO NOTHING;

-- A link has the level of the word it leads to
UPDATE public.words SET level = 'EX'
WHERE id = 212580 AND language_id = 3 AND written_form = 'یِن' AND level = 'B1';

UPDATE public.word_translations t SET level = w.level
FROM public.words w
WHERE w.id = 212580 AND w.written_form = 'یِن'
  AND t.translation_word_id = w.id AND t.level IS DISTINCT FROM w.level;

COMMIT;
