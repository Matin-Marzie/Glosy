-- Fills in translations that exist in one direction only.
--
-- word_translations rows are one-way, and the dictionary reads them from the
-- learning-language word to the native-language word. Many pairs were only
-- added one way: επανδρώνω -> man (verb) existed but man (verb) -> επανδρώνω
-- didn't, so a Greek speaker learning English saw "man" twice, the noun with
-- "άντρας" and the C2 verb with no translation at all.
--
-- For every word with no translation in a language, this adds the reverse of
-- the links that words of that language already have to it. By the last data
-- dump that is about 2,200 English words without Greek, 4,080 Farsi words
-- without English, and a handful in other pairs.
--
-- Words that already have a translation in that language are left alone, so
-- their translations don't grow. As in the existing rows, the link's level is
-- the level of the word it points to.
--
-- It also adds the word "nerd", which was missing: nerd (English, B2) and
-- σπασίκλας (Greek, C1), linked both ways with each other, with φυτό (also
-- Greek slang for a nerd, until now only "plant") and with the Farsi خَرخون,
-- whose spelling is corrected from خُرخون.
-- "dice" was missing in all three languages: dice, ζάρι and تاس (all B1).
--
-- Seven English verbs had a Farsi noun of another meaning as translation, such
-- as spread -> سُفره (tablecloth). They get the right verb instead.
--
-- Finally, it gives 180 common English words (ids 8778-8968: should, both,
-- quick, tend...) a real level. They were all EX, which is meant for names and
-- specialist terms, so they counted towards no level and were never added as
-- known words. The levels are estimates. Only words still at EX are changed.
-- Existing user_vocabulary rows are not touched. "hyena" and ύαινα go from B1 to
-- EX.
--
-- Running this again changes nothing.

BEGIN;

-- 1. Levels for common English words that were left at EX.
--    (id, word, old level, new level)
CREATE TEMP TABLE new_levels (id bigint, written_form text, old_level text, new_level text) ON COMMIT DROP;

INSERT INTO new_levels (id, written_form, old_level, new_level) VALUES
    (8778, 'should', 'EX', 'A1'),
    (8779, 'both', 'EX', 'A1'),
    (8780, 'quite', 'EX', 'A1'),
    (8781, 'low', 'EX', 'A1'),
    (8798, 'guy', 'EX', 'A1'),
    (8811, 'science', 'EX', 'A1'),
    (8815, 'okay', 'EX', 'A1'),
    (8829, 'quick', 'EX', 'A1'),
    (8831, 'cry', 'EX', 'A1'),
    (8835, 'repeat', 'EX', 'A1'),
    (8840, 'quiet', 'EX', 'A1'),
    (8853, 'shoe', 'EX', 'A1'),
    (8880, 'sick', 'EX', 'A1'),
    (8895, 'shirt', 'EX', 'A1'),
    (8899, 'bike', 'EX', 'A1'),
    (8913, 'mom', 'EX', 'A1'),
    (8920, 'boot', 'EX', 'A1'),
    (8957, 'sheep', 'EX', 'A1'),
    (8785, 'toward', 'EX', 'A2'),
    (8787, 'improve', 'EX', 'A2'),
    (8790, 'percent', 'EX', 'A2'),
    (8791, 'instead', 'EX', 'A2'),
    (8794, 'private', 'EX', 'A2'),
    (8796, 'section', 'EX', 'A2'),
    (8797, 'press', 'EX', 'A2'),
    (8801, 'purpose', 'EX', 'A2'),
    (8805, 'organize', 'EX', 'A2'),
    (8813, 'property', 'EX', 'A2'),
    (8816, 'mix', 'EX', 'A2'),
    (8819, 'hang', 'EX', 'A2'),
    (8824, 'reader', 'EX', 'A2'),
    (8847, 'scientist', 'EX', 'A2'),
    (8849, 'gun', 'EX', 'A2'),
    (8856, 'relax', 'EX', 'A2'),
    (8868, 'license', 'EX', 'A2'),
    (8870, 'lovely', 'EX', 'A2'),
    (8871, 'lock', 'EX', 'A2'),
    (8877, 'neighborhood', 'EX', 'A2'),
    (8883, 'advise', 'EX', 'A2'),
    (8891, 'lucky', 'EX', 'A2'),
    (8907, 'prisoner', 'EX', 'A2'),
    (8910, 'anymore', 'EX', 'A2'),
    (8917, 'loud', 'EX', 'A2'),
    (8944, 'humor', 'EX', 'A2'),
    (8953, 'grammar', 'EX', 'A2'),
    (8955, 'verb', 'EX', 'A2'),
    (8963, 'listener', 'EX', 'A2'),
    (8966, 'alright', 'EX', 'A2'),
    (8782, 'deal', 'EX', 'B1'),
    (8783, 'involve', 'EX', 'B1'),
    (8784, 'require', 'EX', 'B1'),
    (8786, 'rise', 'EX', 'B1'),
    (8789, 'itself', 'EX', 'B1'),
    (8792, 'realize', 'EX', 'B1'),
    (8793, 'relate', 'EX', 'B1'), 
    (8795, 'represent', 'EX', 'B1'),
    (8799, 'production', 'EX', 'B1'),
    (8800, 'occur', 'EX', 'B1'),
    (8802, 'prove', 'EX', 'B1'),
    (8803, 'treat', 'EX', 'B1'),
    (8804, 'identify', 'EX', 'B1'),
    (8806, 'suffer', 'EX', 'B1'),
    (8807, 'strategy', 'EX', 'B1'),
    (8808, 'tend', 'EX', 'B1'),
    (8809, 'unclear', 'EX', 'B1'),
    (8810, 'profit', 'EX', 'B1'),
    (8812, 'reflect', 'EX', 'B1'),
    (8814, 'previous', 'EX', 'B1'),
    (8817, 'admit', 'EX', 'B1'),
    (8818, 'primary', 'EX', 'B1'),
    (8820, 'examine', 'EX', 'B1'),
    (8821, 'lay', 'EX', 'B1'),
    (8825, 'labor', 'EX', 'B1'),
    (8826, 'roll', 'EX', 'B1'),
    (8827, 'crowd', 'EX', 'B1'),
    (8830, 'spread', 'EX', 'B1'),
    (8832, 'confirm', 'EX', 'B1'),
    (8833, 'survive', 'EX', 'B1'),
    (8834, 'combine', 'EX', 'B1'),
    (8837, 'appreciate', 'EX', 'B1'),
    (8838, 'gather', 'EX', 'B1'),
    (8839, 'promote', 'EX', 'B1'),
    (8841, 'expand', 'EX', 'B1'),
    (8844, 'convince', 'EX', 'B1'),
    (8846, 'cycle', 'EX', 'B1'),
    (8848, 'route', 'EX', 'B1'),
    (8850, 'ignore', 'EX', 'B1'),
    (8851, 'locate', 'EX', 'B1'),
    (8852, 'remind', 'EX', 'B1'),
    (8854, 'ought', 'EX', 'B1'),
    (8855, 'proper', 'EX', 'B1'),
    (8857, 'afford', 'EX', 'B1'),
    (8858, 'arrest', 'EX', 'B1'),
    (8859, 'explore', 'EX', 'B1'),
    (8860, 'hire', 'EX', 'B1'),
    (8862, 'investigate', 'EX', 'B1'),
    (8863, 'concentrate', 'EX', 'B1'),
    (8864, 'consist', 'EX', 'B1'),
    (8865, 'previously', 'EX', 'B1'),
    (8869, 'rely', 'EX', 'B1'),
    (8872, 'honor', 'EX', 'B1'),
    (8873, 'retire', 'EX', 'B1'),
    (8874, 'analyze', 'EX', 'B1'),
    (8875, 'presentation', 'EX', 'B1'),
    (8878, 'reject', 'EX', 'B1'),
    (8879, 'protest', 'EX', 'B1'),
    (8881, 'kick', 'EX', 'B1'),
    (8882, 'attach', 'EX', 'B1'),
    (8885, 'producer', 'EX', 'B1'),
    (8886, 'qualify', 'EX', 'B1'),
    (8887, 'disk', 'EX', 'B1'),
    (8890, 'freeze', 'EX', 'B1'),
    (8892, 'proud', 'EX', 'B1'),
    (8894, 'highlight', 'EX', 'B1'),
    (8896, 'breathe', 'EX', 'B1'),
    (8897, 'confuse', 'EX', 'B1'),
    (8900, 'educate', 'EX', 'B1'),
    (8902, 'hunt', 'EX', 'B1'),
    (8903, 'shoot', 'EX', 'B1'),
    (8909, 'sink', 'EX', 'B1'),
    (8914, 'frighten', 'EX', 'B1'),
    (8919, 'bend', 'EX', 'B1'),
    (8921, 'criticize', 'EX', 'B1'),
    (8925, 'admire', 'EX', 'B1'),
    (8927, 'bury', 'EX', 'B1'),
    (8930, 'burst', 'EX', 'B1'),
    (8931, 'buyer', 'EX', 'B1'),
    (8933, 'embarrass', 'EX', 'B1'),
    (8935, 'publisher', 'EX', 'B1'),
    (8936, 'entertain', 'EX', 'B1'),
    (8937, 'injure', 'EX', 'B1'),
    (8938, 'automatically', 'EX', 'B1'),
    (8939, 'fancy', 'EX', 'B1'),
    (8941, 'pretend', 'EX', 'B1'),
    (8946, 'scan', 'EX', 'B1'),
    (8948, 'pro', 'EX', 'B1'),
    (8949, 'catalog', 'EX', 'B1'),
    (8951, 'bite', 'EX', 'B1'),
    (8961, 'gently', 'EX', 'B1'),
    (8962, 'cough', 'EX', 'B1'),
    (8968, 'thirst', 'EX', 'B1'),
    (8822, 'federal', 'EX', 'B2'),
    (8823, 'excite', 'EX', 'B2'),
    (8828, 'defense', 'EX', 'B2'),
    (8836, 'scheme', 'EX', 'B2'),
    (8842, 'commit', 'EX', 'B2'),
    (8843, 'tire', 'EX', 'B2'),
    (8845, 'invest', 'EX', 'B2'),
    (8867, 'judgment', 'EX', 'B2'),
    (8876, 'bore', 'EX', 'B2'),
    (8884, 'voter', 'EX', 'B2'),
    (8888, 'emphasize', 'EX', 'B2'),
    (8889, 'complicate', 'EX', 'B2'),
    (8893, 'manufacturer', 'EX', 'B2'),
    (8898, 'aside', 'EX', 'B2'),
    (8901, 'exhibit', 'EX', 'B2'),
    (8904, 'supplier', 'EX', 'B2'),
    (8905, 'governor', 'EX', 'B2'),
    (8906, 'virtually', 'EX', 'B2'),
    (8908, 'assist', 'EX', 'B2'),
    (8911, 'fascinate', 'EX', 'B2'),
    (8915, 'adviser', 'EX', 'B2'),
    (8916, 'stem', 'EX', 'B2'),
    (8918, 'bloody', 'EX', 'B2'),
    (8922, 'characterize', 'EX', 'B2'),
    (8923, 'specialize', 'EX', 'B2'),
    (8924, 'offense', 'EX', 'B2'),
    (8926, 'dialog', 'EX', 'B2'),
    (8929, 'depress', 'EX', 'B2'),
    (8932, 'dedicate', 'EX', 'B2'),
    (8934, 'pump', 'EX', 'B2'),
    (8940, 'whilst', 'EX', 'B2'),
    (8942, 'inquiry', 'EX', 'B2'),
    (8945, 'cooperation', 'EX', 'B2'),
    (8950, 'consume', 'EX', 'B2'),
    (8952, 'exhaust', 'EX', 'B2'),
    (8954, 'revise', 'EX', 'B2'),
    (8956, 'harbor', 'EX', 'B2'),
    (8959, 'summarize', 'EX', 'B2'),
    (8960, 'server', 'EX', 'B2');

UPDATE public.words w
SET level = n.new_level
FROM new_levels n
WHERE w.id = n.id
  AND w.language_id = (SELECT id FROM public.languages WHERE code = 'en')
  AND w.written_form = n.written_form
  AND w.level = n.old_level;

-- A link carries the level of the word it points to
UPDATE public.word_translations t
SET level = w.level
FROM new_levels n
JOIN public.words w ON w.id = n.id AND w.written_form = n.written_form
WHERE t.translation_word_id = w.id
  AND t.level = n.old_level
  AND w.level = n.new_level;

-- The other way: "hyena" is too rare for B1, in English and in Greek.
UPDATE public.words
SET level = 'EX'
WHERE (id, written_form) IN ((9556, 'hyena'), (133077, 'ύαινα'))
  AND level = 'B1';

UPDATE public.word_translations t
SET level = 'EX'
FROM public.words w
WHERE w.id = t.translation_word_id
  AND (w.id, w.written_form) IN ((9556, 'hyena'), (133077, 'ύαινα'))
  AND w.level = 'EX'
  AND t.level = 'B1';

-- 2. Spelling: the Farsi for "nerd / bookworm" is kharkhun, not khorkhun.
UPDATE public.words
SET written_form = 'خَرخون'
WHERE id = 206193 AND written_form = 'خُرخون';

-- 3. Missing words. New words take the next free id in their language's range
-- (see readme.txt).
INSERT INTO public.words (id, written_form, part_of_speech, language_id, level)
SELECT (SELECT max(id) FROM public.words WHERE language_id = l.id)
        + row_number() OVER (PARTITION BY l.id ORDER BY v.position),
    v.written_form, v.part_of_speech, l.id, v.level
FROM (VALUES
    (1, 'en', 'nerd', 'n', 'B2'),
    (2, 'el', 'σπασίκλας', 'n', 'C1'),
    (3, 'en', 'dice', 'n', 'B1'),
    (4, 'el', 'ζάρι', 'n', 'B1'),
    (5, 'fa', 'تاس', 'noun', 'B1'),
    (6, 'fa', 'فِشار دادَن', 'verb', 'B1'), -- to press
    (7, 'fa', 'پَخش شُدَن', 'verb', 'B1'), -- to spread
    (8, 'fa', 'قُفل کَردَن', 'verb', 'A2') -- to lock
) AS v (position, code, written_form, part_of_speech, level)
JOIN public.languages l ON l.code = v.code
WHERE NOT EXISTS (
    SELECT 1 FROM public.words w
    WHERE w.language_id = l.id AND w.written_form = v.written_form
);

-- 4. English verbs that were translated with a Farsi noun of another meaning.
-- Their right translations are in the pairs below.
DELETE FROM public.word_translations t
USING (VALUES
    (8797, 204313), -- press (v) -> مَطبوعات (newspapers)
    (8786, 201576), -- rise (v) -> طُلوع (sunrise)
    (8830, 200726), -- spread (v) -> سُفره (tablecloth)
    (8909, 205475), -- sink (v) -> سینک (kitchen sink)
    (8843, 209294), -- tire (v) -> لاستیک (car tyre)
    (8919, 201872), -- bend (v) -> پیچ (bend in a road)
    (8871, 203538), -- lock (v) -> قُفل (a lock)
    -- These two belong to the nouns "sink" and "lock"
    (205475, 8909), -- سینک -> sink (v)
    (203538, 8871)  -- قُفل -> lock (v)
) AS wrong (word_id, translation_word_id)
WHERE t.word_id = wrong.word_id
  AND t.translation_word_id = wrong.translation_word_id;

-- Linked in both directions
WITH pairs (code_a, word_a, pos_a, code_b, word_b, pos_b) AS (
    VALUES
        ('en', 'nerd', 'n', 'el', 'φυτό', 'n'),
        ('en', 'nerd', 'n', 'el', 'σπασίκλας', 'n'),
        ('en', 'nerd', 'n', 'fa', 'خَرخون', 'noun'),
        ('el', 'σπασίκλας', 'n', 'fa', 'خَرخون', 'noun'),
        ('en', 'dice', 'n', 'el', 'ζάρι', 'n'),
        ('en', 'dice', 'n', 'fa', 'تاس', 'noun'),
        ('el', 'ζάρι', 'n', 'fa', 'تاس', 'noun'),
        ('en', 'press', 'v', 'fa', 'فِشار دادَن', 'verb'),
        ('el', 'πιέζω', 'v', 'fa', 'فِشار دادَن', 'verb'),
        ('en', 'rise', 'v', 'fa', 'بالا رَفتَن', 'verb'),
        ('en', 'spread', 'v', 'fa', 'پَخش شُدَن', 'verb'),
        ('el', 'εξαπλώνομαι', 'v', 'fa', 'پَخش شُدَن', 'verb'),
        ('en', 'sink', 'v', 'fa', 'غَرق شُدَن', 'verb'),
        ('en', 'sink', 'n', 'fa', 'سینک', 'noun'),
        ('en', 'tire', 'v', 'fa', 'خَسته کَردَن', 'verb'),
        ('en', 'bend', 'v', 'fa', 'خَم کَردَن', 'verb'),
        ('en', 'lock', 'v', 'fa', 'قُفل کَردَن', 'verb'),
        ('el', 'κλειδώνω', 'v', 'fa', 'قُفل کَردَن', 'verb'),
        ('en', 'lock', 'n', 'fa', 'قُفل', 'noun')
),
links AS (
    SELECT code_a, word_a, pos_a, code_b, word_b, pos_b FROM pairs
    UNION ALL
    SELECT code_b, word_b, pos_b, code_a, word_a, pos_a FROM pairs
)
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT a.id, b.id, b.level
FROM links
JOIN public.languages la ON la.code = links.code_a
JOIN public.words a
    ON a.language_id = la.id AND a.written_form = links.word_a AND a.part_of_speech = links.pos_a
JOIN public.languages lb ON lb.code = links.code_b
JOIN public.words b
    ON b.language_id = lb.id AND b.written_form = links.word_b AND b.part_of_speech = links.pos_b
ON CONFLICT (word_id, translation_word_id) DO NOTHING;

-- 5. The missing reverse translations.
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT w.id, tw.id, tw.level
FROM public.word_translations t
JOIN public.words tw ON tw.id = t.word_id
JOIN public.words w ON w.id = t.translation_word_id
WHERE w.language_id <> tw.language_id
  AND NOT EXISTS (
      SELECT 1
      FROM public.word_translations t2
      JOIN public.words tw2 ON tw2.id = t2.translation_word_id
      WHERE t2.word_id = w.id
        AND tw2.language_id = tw.language_id
  )
ORDER BY w.id, tw.id
ON CONFLICT (word_id, translation_word_id) DO NOTHING;

COMMIT;
