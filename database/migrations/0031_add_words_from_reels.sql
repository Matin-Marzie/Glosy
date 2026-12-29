-- Adds seven Farsi words that reel subtitles use and the dictionary didn't have.
--
-- Where the English or Greek word is in the dictionary, the two are linked in
-- both directions. Otherwise the translation is plain text (see 0024). Running
-- it again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT v.id, v.written_form, v.part_of_speech, NULL, NULL, 3, v.level, NULL
FROM (VALUES
    (214404, 'بَرپا', 'interjection', 'B1'),
    (214405, 'اِسپرِسو', 'noun', 'EX'),
    (214406, 'یِکی', 'pronoun', 'A1'),
    (214407, 'هَمِگی', 'pronoun', 'B1'),
    (214408, 'ماشالله', 'interjection', 'A2'),
    (214411, 'سَلام‌عَلَیکُم', 'interjection', 'A2'),
    (214412, 'خوردَنی', 'adjective', 'B1')
) AS v (id, written_form, part_of_speech, level)
WHERE NOT EXISTS (
    SELECT 1 FROM public.words w WHERE w.language_id = 3 AND w.written_form = v.written_form
);

-- Translations that are words of the dictionary, in both directions
WITH pairs (a, b) AS (
    SELECT w.id, other.id
    FROM (VALUES
        ('بَرپا', 102390, 'όρθιος'),
        ('یِکی', 509, 'one'),
        ('یِکی', 588, 'someone'),
        ('یِکی', 100401, 'κάποιος'),
        ('هَمِگی', 224, 'everyone'),
        ('هَمِگی', 100556, 'όλος')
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
    ('بَرپا', 'on your feet!', 'en'),
    ('اِسپرِسو', 'espresso', 'en'),
    ('اِسپرِسو', 'εσπρέσο', 'el'),
    ('ماشالله', 'Mashallah', 'en'),
    ('ماشالله', 'Μασαλάχ', 'el'),
    ('سَلام‌عَلَیکُم', 'peace be upon you', 'en'),
    ('سَلام‌عَلَیکُم', 'ειρήνη υμίν', 'el'),
    ('خوردَنی', 'edible', 'en'),
    ('خوردَنی', 'φαγώσιμος', 'el')
) AS v (written_form, text, code)
JOIN public.languages l ON l.code = v.code
JOIN public.words w ON w.language_id = 3 AND w.written_form = v.written_form
ON CONFLICT DO NOTHING;

COMMIT;
