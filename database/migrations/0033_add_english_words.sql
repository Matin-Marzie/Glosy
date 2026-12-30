-- Adds twenty English words that were missing from the dictionary, and corrects
-- five that were there.
--
-- Where the Greek or Farsi word is in the dictionary, the two are linked in both
-- directions. Otherwise the translation is plain text (see 0024).
--
-- A word with several meanings is one record with several translations (see
-- 0027), so "novel" (new) and "to respect" (take into account) get translations,
-- not a second record.
--
-- Running it again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT v.id, v.written_form, v.part_of_speech, NULL, NULL, 1, v.level, NULL
FROM (VALUES
    (13630, 'lag', 'n / v', 'C1'),
    (13631, 'reap', 'v', 'C2'),
    (13632, 'defuse', 'v', 'C2'),
    (13633, 'roll out', 'v', 'C1'),
    (13634, 'tertiary', 'adj', 'C1'),
    (13635, 'extracurricular', 'adj', 'B2'),
    (13636, 'biomass', 'n', 'C1'),
    (13637, 'fine-grained', 'adj', 'C2'),
    (13638, 'warmonger', 'n', 'C2'),
    (13639, 'coarse', 'adj', 'C1'),
    (13640, 'contaminate', 'v', 'C1'),
    (13641, 'pollute', 'v', 'B2'),
    (13642, 'ablation', 'n', 'C2'),
    (13643, 'stigmatize', 'v', 'C2'),
    (13644, 'draft age', 'n', 'C2'),
    (13645, 'brag', 'v', 'C1'),
    (13646, 'dockworker', 'n', 'C1'),
    (13647, 'granularity', 'n', 'C2'),
    (13648, 'to sack', 'v', 'B2'),
    (13649, 'decapitation', 'n', 'C2')
) AS v (id, written_form, part_of_speech, level)
WHERE NOT EXISTS (
    SELECT 1 FROM public.words w WHERE w.language_id = 1 AND w.written_form = v.written_form
);

-- "novel" is also an adjective, and "obscure" also a verb
UPDATE public.words SET part_of_speech = 'n / adj'
WHERE id = 1389 AND language_id = 1 AND written_form = 'novel' AND part_of_speech = 'n';

UPDATE public.words SET part_of_speech = 'v / adj'
WHERE id = 6218 AND language_id = 1 AND written_form = 'obscure' AND part_of_speech = 'adj';

-- The Greek translation of "obscure" becomes συγκαλύπτω (below). ασαφής keeps
-- its own link to "obscure".
DELETE FROM public.word_translations t
USING public.words w, public.words other
WHERE t.word_id = w.id AND t.translation_word_id = other.id
  AND w.id = 6218 AND w.written_form = 'obscure'
  AND other.id = 124195 AND other.written_form = 'ασαφής';

-- عَزم is a noun (determination), so it doesn't translate the verb "resolve".
-- حَل کَردَن replaces it (below).
DELETE FROM public.word_translations t
USING public.words w, public.words other
WHERE t.word_id = w.id AND t.translation_word_id = other.id
  AND w.id = 3604 AND w.written_form = 'resolve'
  AND other.id = 205947 AND other.written_form = 'عَزم';

-- "prone" moves from B2 to C1. A link has the level of the word it leads to.
UPDATE public.words SET level = 'C1'
WHERE id = 10166 AND language_id = 1 AND written_form = 'prone' AND level = 'B2';

UPDATE public.word_translations t SET level = w.level
FROM public.words w
WHERE w.id = 10166 AND w.written_form = 'prone'
  AND t.translation_word_id = w.id AND t.level IS DISTINCT FROM w.level;

-- Translations that are words of the dictionary, in both directions
WITH pairs (a, b) AS (
    SELECT w.id, other.id
    FROM (VALUES
        ('lag', 102222, 'καθυστέρηση'),
        ('lag', 202076, 'تأخیر'),
        ('defuse', 212032, 'خُنثی کَردَن'),
        ('fine-grained', 103181, 'λεπτομερής'),
        ('coarse', 107135, 'τραχύς'),
        ('coarse', 206575, 'زِبر'),
        ('coarse', 205400, 'دُرُشت'),
        ('contaminate', 103233, 'μολύνω'),
        ('contaminate', 210145, 'آلوده کَردَن'),
        ('pollute', 103233, 'μολύνω'),
        ('pollute', 210145, 'آلوده کَردَن'),
        ('ablation', 101951, 'αφαίρεση'),
        ('ablation', 203857, 'حَذف'),
        ('brag', 124051, 'καυχιέμαι'),
        ('brag', 209880, 'لاف زَدَن'),
        ('to sack', 103701, 'απολύω'),
        ('to sack', 209444, 'اِخراج کَردَن'),
        ('resolve', 202184, 'حَل کَردَن'),
        ('novel', 149047, 'καινοτόμος'),
        ('novel', 103403, 'πρωτότυπος'),
        ('to respect', 202893, 'دَر نَظَر گِرِفتَن'),
        ('obscure', 202648, 'پِنهان کَردَن')
    ) AS v (written_form, other_id, other_form)
    JOIN public.words w ON w.language_id = 1 AND w.written_form = v.written_form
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
    ('reap', 'θερίζω', 'el'),
    ('reap', 'αποκομίζω', 'el'),
    ('reap', 'دِرو کَردَن', 'fa'),
    ('defuse', 'εξουδετερώνω', 'el'),
    ('defuse', 'εκτονώνω', 'el'),
    ('roll out', 'λανσάρω', 'el'),
    ('roll out', 'عَرضه کَردَن', 'fa'),
    ('tertiary', 'τριτοβάθμιος', 'el'),
    ('tertiary', 'τριτογενής', 'el'),
    ('tertiary', 'ثالِث', 'fa'),
    ('extracurricular', 'εξωσχολικός', 'el'),
    ('extracurricular', 'فوقِ‌بَرنامه', 'fa'),
    ('biomass', 'βιομάζα', 'el'),
    ('biomass', 'زیست‌توده', 'fa'),
    ('fine-grained', 'λεπτόκοκκος', 'el'),
    ('fine-grained', 'ریزدانه', 'fa'),
    ('warmonger', 'πολεμοκάπηλος', 'el'),
    ('warmonger', 'جَنگ‌اَفروز', 'fa'),
    ('coarse', 'χονδρόκοκκος', 'el'),
    ('pollute', 'ρυπαίνω', 'el'),
    ('ablation', 'εκτομή', 'el'),
    ('stigmatize', 'στιγματίζω', 'el'),
    ('stigmatize', 'اَنگ زَدَن', 'fa'),
    ('draft age', 'στρατεύσιμη ηλικία', 'el'),
    ('draft age', 'سِنِّ سَربازی', 'fa'),
    ('dockworker', 'λιμενεργάτης', 'el'),
    ('dockworker', 'کارگَرِ بَندَر', 'fa'),
    ('granularity', 'βαθμός λεπτομέρειας', 'el'),
    ('granularity', 'ریزدانگی', 'fa'),
    ('decapitation', 'αποκεφαλισμός', 'el'),
    ('decapitation', 'گَردَن‌زَنی', 'fa'),
    ('novel', 'نوآورانه', 'fa'),
    ('to respect', 'λαμβάνω υπόψη', 'el'),
    ('obscure', 'συγκαλύπτω', 'el')
) AS v (written_form, text, code)
JOIN public.languages l ON l.code = v.code
JOIN public.words w ON w.language_id = 1 AND w.written_form = v.written_form
ON CONFLICT DO NOTHING;

COMMIT;
