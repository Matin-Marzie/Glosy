-- Takes "to" out of the written form of English verbs: "to bake" is now "bake".
-- The home search matches the start of a word, so "bake" didn't find "to bake".
-- The "to" is in words.article instead, as it already was for "read" and "buy".
--
-- 1. 146 of these verbs also had a plain record ("to admit" and "admit"). They are
--    merged as in 0027: one record for each word, with all its translations. The
--    record with the lowest level stays and, if both have the same level, the one
--    with the smallest id. It gets the translations, the links from other words, the
--    reel subtitles and, for users who saved only the removed one, the saved word
--    with its review progress.
--
--    "to apologise" and "to summarise" are merged with "apologize" and "summarize".
--
-- 2. The 66 records that stay and still start with "to " are renamed.
--
-- 3. A verb merged with a noun is now "n / v" or "v / n".
--
-- 4. Three wrong Greek translations are removed: dislike -> αρέσω (to like),
--    poison -> φυσιολογικός (normal) and lack -> περίοδος (period).
--
-- dialogues.sentences_json has a copy of the words of each subtitle, with their
-- ids, so it is updated too.
--
-- 20 verbs keep their "to", because the plain record has a different meaning
-- ("to store" and "store"): block, board, commit, face, fancy, file, iron, note, point,
-- release, rule, set, shift, sort, spot, state, stick, store, suit, type.
-- "to the north" and "to be taught" aren't verbs with a "to", so they stay as well.
--
-- Words are matched on id and written form, so running it again changes nothing.
-- Run it after 0035.

BEGIN;

-- 1. Duplicates: the word to remove, and the one that stays
CREATE TEMP TABLE duplicates (id bigint PRIMARY KEY, written_form text, kept_id bigint, kept_form text) ON COMMIT DROP;

INSERT INTO duplicates (id, written_form, kept_id, kept_form) VALUES
    (1776, 'to access', 1775, 'access'),
    (1786, 'to advise', 8883, 'advise'),
    (1793, 'to aim', 1792, 'aim'),
    (1804, 'to announce', 8501, 'announce'),
    (1810, 'to apologise', 8453, 'apologize'),
    (1822, 'to attract', 8505, 'attract'),
    (1828, 'to award', 919, 'award'),
    (1833, 'to balance', 1832, 'balance'),
    (1835, 'to ban', 1834, 'ban'),
    (1838, 'to base', 1837, 'base'),
    (1848, 'to benefit', 934, 'benefit'),
    (1854, 'to bomb', 1853, 'bomb'),
    (1857, 'to bother', 8496, 'bother'),
    (1884, 'to challenge', 1883, 'challenge'),
    (1889, 'to charge', 1888, 'charge'),
    (1897, 'to claim', 1896, 'claim'),
    (1899, 'to click', 1898, 'click'),
    (1909, 'to comment', 1022, 'comment'),
    (1920, 'to conclude', 8498, 'conclude'),
    (1927, 'contact', 1926, 'to contact'),
    (1932, 'to contrast', 1931, 'contrast'),
    (1942, 'to cover', 1941, 'cover'),
    (1944, 'to create', 8458, 'create'),
    (1955, 'to damage', 1954, 'damage'),
    (1958, 'to decorate', 8464, 'decorate'),
    (1960, 'to deliver', 8474, 'deliver'),
    (1977, 'to discuss', 8486, 'discuss'),
    (1978, 'to dislike', 8445, 'dislike'),
    (1979, 'to divide', 8466, 'divide'),
    (1981, 'to donate', 8484, 'donate'),
    (1983, 'to doubt', 1982, 'doubt'),
    (2008, 'to encourage', 8491, 'encourage'),
    (2021, 'to escape', 8495, 'escape'),
    (2027, 'to exchange', 2026, 'exchange'),
    (2038, 'to export', 2037, 'export'),
    (2049, 'to fear', 1163, 'fear'),
    (2051, 'to feature', 2050, 'feature'),
    (2052, 'to feed', 8451, 'feed'),
    (2064, 'to flood', 2063, 'flood'),
    (2067, 'to flow', 2066, 'flow'),
    (2068, 'to fold', 8462, 'fold'),
    (2072, 'to force', 2071, 'force'),
    (2082, 'to fry', 9116, 'fry'),
    (2085, 'to function', 2084, 'function'),
    (2104, 'to graduate', 8083, 'graduate'),
    (2109, 'to guard', 2108, 'guard'),
    (2111, 'to hang', 8819, 'hang'),
    (2122, 'to hint', 2121, 'hint'),
    (2130, 'to host', 2129, 'host'),
    (2137, 'to imagine', 8504, 'imagine'),
    (2143, 'to import', 2142, 'import'),
    (2147, 'to improve', 8787, 'improve'),
    (2151, 'to indicate', 8516, 'indicate'),
    (2157, 'to influence', 2156, 'influence'),
    (2163, 'to intend', 8465, 'intend'),
    (2174, 'to judge', 2173, 'judge'),
    (2183, 'to label', 2182, 'label'),
    (2186, 'to lack', 2185, 'lack'),
    (2198, 'to level', 1318, 'level'),
    (2199, 'to lie', 402, 'lie'),
    (2201, 'to limit', 2200, 'limit'),
    (2224, 'to measure', 2223, 'measure'),
    (2231, 'to mix', 8816, 'mix'),
    (2237, 'to murder', 2236, 'murder'),
    (2280, 'to participate', 8477, 'participate'),
    (2291, 'to persuade', 8514, 'persuade'),
    (2295, 'to pin', 2294, 'pin'),
    (2308, 'to poison', 2307, 'poison'),
    (2320, 'to pour', 8450, 'pour'),
    (2326, 'to pray', 8473, 'pray'),
    (2332, 'to queue', 2331, 'queue'),
    (2336, 'to quote', 2335, 'quote'),
    (2360, 'to remain', 8459, 'remain'),
    (2364, 'to rent', 2363, 'rent'),
    (2371, 'to respect', 2370, 'respect'),
    (2382, 'to risk', 2381, 'risk'),
    (2404, 'to separate', 1572, 'separate'),
    (2417, 'to shine', 8489, 'shine'),
    (2421, 'to shock', 2420, 'shock'),
    (2436, 'to slap', 7784, 'slap'),
    (2438, 'to slice', 2437, 'slice'),
    (2446, 'to solve', 8492, 'solve'),
    (2461, 'to spy', 2460, 'spy'),
    (2486, 'to supply', 2485, 'supply'),
    (2493, 'to switch', 2492, 'switch'),
    (2518, 'to translate', 8463, 'translate'),
    (2542, 'to update', 7965, 'update'),
    (2544, 'to upset', 1722, 'upset'),
    (8782, 'deal', 1956, 'to deal'),
    (8784, 'require', 2367, 'to require'),
    (8786, 'rise', 2380, 'to rise'),
    (8793, 'relate', 2350, 'to relate'),
    (8795, 'represent', 2366, 'to represent'),
    (8800, 'occur', 2259, 'to occur'),
    (8803, 'treat', 2520, 'to treat'),
    (8806, 'suffer', 2479, 'to suffer'),
    (8808, 'tend', 2503, 'to tend'),
    (8812, 'reflect', 2347, 'to reflect'),
    (8817, 'admit', 1784, 'to admit'),
    (8820, 'examine', 2025, 'to examine'),
    (8821, 'lay', 2188, 'to lay'),
    (8826, 'roll', 2384, 'to roll'),
    (8830, 'spread', 2458, 'to spread'),
    (8832, 'confirm', 1922, 'to confirm'),
    (8833, 'survive', 2490, 'to survive'),
    (8834, 'combine', 1908, 'to combine'),
    (8837, 'appreciate', 1813, 'to appreciate'),
    (8838, 'gather', 2089, 'to gather'),
    (8841, 'expand', 2030, 'to expand'),
    (8844, 'convince', 1934, 'to convince'),
    (8845, 'invest', 2165, 'to invest'),
    (8850, 'ignore', 2135, 'to ignore'),
    (8851, 'locate', 2207, 'to locate'),
    (8852, 'remind', 2361, 'to remind'),
    (8857, 'afford', 1787, 'to afford'),
    (8858, 'arrest', 1815, 'to arrest'),
    (8859, 'explore', 2035, 'to explore'),
    (8860, 'hire', 2120, 'to hire'),
    (8862, 'investigate', 2166, 'to investigate'),
    (8863, 'concentrate', 1919, 'to concentrate'),
    (8873, 'retire', 2376, 'to retire'),
    (8878, 'reject', 2349, 'to reject'),
    (8881, 'kick', 2178, 'to kick'),
    (8882, 'attach', 1820, 'to attach'),
    (8886, 'qualify', 2330, 'to qualify'),
    (8890, 'freeze', 2075, 'to freeze'),
    (8894, 'highlight', 2118, 'to highlight'),
    (8896, 'breathe', 1862, 'to breathe'),
    (8897, 'confuse', 1923, 'to confuse'),
    (8900, 'educate', 1995, 'to educate'),
    (8902, 'hunt', 2132, 'to hunt'),
    (8903, 'shoot', 2419, 'to shoot'),
    (8908, 'assist', 1818, 'to assist'),
    (8909, 'sink', 2432, 'to sink'),
    (8914, 'frighten', 2078, 'to frighten'),
    (8919, 'bend', 1847, 'to bend'),
    (8925, 'admire', 1783, 'to admire'),
    (8927, 'bury', 1867, 'to bury'),
    (8930, 'burst', 1866, 'to burst'),
    (8936, 'entertain', 2012, 'to entertain'),
    (8937, 'injure', 2159, 'to injure'),
    (8946, 'scan', 2396, 'to scan'),
    (8951, 'bite', 1849, 'to bite'),
    (8954, 'revise', 2378, 'to revise'),
    (8959, 'summarize', 2483, 'to summarise'),
    (12963, 'fasten', 2046, 'to fasten');

-- For the subtitles, which are updated last
CREATE TEMP TABLE replaced ON COMMIT DROP AS SELECT id, kept_id FROM duplicates;

DELETE FROM duplicates d
WHERE NOT EXISTS (SELECT 1 FROM public.words w WHERE w.id = d.id AND w.language_id = 1 AND w.written_form = d.written_form)
   OR NOT EXISTS (SELECT 1 FROM public.words w WHERE w.id = d.kept_id AND w.language_id = 1 AND w.written_form = d.kept_form);

-- Links to other words, in both directions. Both ends can be a duplicate.
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT DISTINCT a.id, b.id, b.level
FROM public.word_translations t
LEFT JOIN duplicates da ON da.id = t.word_id
LEFT JOIN duplicates db ON db.id = t.translation_word_id
JOIN public.words a ON a.id = COALESCE(da.kept_id, t.word_id)
JOIN public.words b ON b.id = COALESCE(db.kept_id, t.translation_word_id)
WHERE (da.id IS NOT NULL OR db.id IS NOT NULL)
  AND a.id <> b.id
ON CONFLICT DO NOTHING;

-- Translations that are plain text
INSERT INTO public.word_translations (word_id, text, text_language_id, level)
SELECT DISTINCT ON (d.kept_id, t.text_language_id, t.text) d.kept_id, t.text, t.text_language_id, t.level
FROM public.word_translations t
JOIN duplicates d ON d.id = t.word_id
WHERE t.text IS NOT NULL
ON CONFLICT DO NOTHING;

-- Reel subtitles
UPDATE public.sentence_tokens s
SET word_id = d.kept_id
FROM duplicates d
WHERE s.word_id = d.id;

-- Letters (a word belongs to one letter at most)
UPDATE public.letters l
SET word_id = d.kept_id
FROM duplicates d
WHERE l.word_id = d.id
  AND NOT EXISTS (SELECT 1 FROM public.letters k WHERE k.word_id = d.kept_id);

-- Users who saved only the removed word
UPDATE public.user_vocabulary u
SET word_id = d.kept_id
FROM duplicates d
WHERE u.word_id = d.id
  AND NOT EXISTS (
    SELECT 1
    FROM public.user_vocabulary k
    WHERE k.user_id = u.user_id
      AND k.user_languages_id = u.user_languages_id
      AND k.word_id = d.kept_id
  );

DELETE FROM public.words w
USING duplicates d
WHERE w.id = d.id;

-- 2. Written form
CREATE TEMP TABLE spellings (id bigint PRIMARY KEY, old_form text, new_form text) ON COMMIT DROP;

INSERT INTO spellings (id, old_form, new_form) VALUES
    (1783, 'to admire', 'admire'),
    (1784, 'to admit', 'admit'),
    (1787, 'to afford', 'afford'),
    (1806, 'to annoy', 'annoy'),
    (1813, 'to appreciate', 'appreciate'),
    (1815, 'to arrest', 'arrest'),
    (1818, 'to assist', 'assist'),
    (1820, 'to attach', 'attach'),
    (1831, 'to bake', 'bake'),
    (1847, 'to bend', 'bend'),
    (1849, 'to bite', 'bite'),
    (1862, 'to breathe', 'breathe'),
    (1866, 'to burst', 'burst'),
    (1867, 'to bury', 'bury'),
    (1890, 'to cheat', 'cheat'),
    (1908, 'to combine', 'combine'),
    (1919, 'to concentrate', 'concentrate'),
    (1922, 'to confirm', 'confirm'),
    (1923, 'to confuse', 'confuse'),
    (1926, 'to contact', 'contact'),
    (1934, 'to convince', 'convince'),
    (1956, 'to deal', 'deal'),
    (1995, 'to educate', 'educate'),
    (2012, 'to entertain', 'entertain'),
    (2025, 'to examine', 'examine'),
    (2030, 'to expand', 'expand'),
    (2034, 'to explode', 'explode'),
    (2035, 'to explore', 'explore'),
    (2046, 'to fasten', 'fasten'),
    (2075, 'to freeze', 'freeze'),
    (2078, 'to frighten', 'frighten'),
    (2089, 'to gather', 'gather'),
    (2118, 'to highlight', 'highlight'),
    (2120, 'to hire', 'hire'),
    (2132, 'to hunt', 'hunt'),
    (2135, 'to ignore', 'ignore'),
    (2159, 'to injure', 'injure'),
    (2165, 'to invest', 'invest'),
    (2166, 'to investigate', 'investigate'),
    (2178, 'to kick', 'kick'),
    (2188, 'to lay', 'lay'),
    (2207, 'to locate', 'locate'),
    (2259, 'to occur', 'occur'),
    (2330, 'to qualify', 'qualify'),
    (2333, 'to quit', 'quit'),
    (2347, 'to reflect', 'reflect'),
    (2349, 'to reject', 'reject'),
    (2350, 'to relate', 'relate'),
    (2361, 'to remind', 'remind'),
    (2366, 'to represent', 'represent'),
    (2367, 'to require', 'require'),
    (2376, 'to retire', 'retire'),
    (2378, 'to revise', 'revise'),
    (2380, 'to rise', 'rise'),
    (2384, 'to roll', 'roll'),
    (2396, 'to scan', 'scan'),
    (2419, 'to shoot', 'shoot'),
    (2432, 'to sink', 'sink'),
    (2434, 'to skip', 'skip'),
    (2435, 'to slam', 'slam'),
    (2458, 'to spread', 'spread'),
    (2479, 'to suffer', 'suffer'),
    (2483, 'to summarise', 'summarize'),
    (2490, 'to survive', 'survive'),
    (2503, 'to tend', 'tend'),
    (2520, 'to treat', 'treat');

UPDATE public.words w
SET written_form = s.new_form
FROM spellings s
WHERE w.id = s.id
  AND w.language_id = 1
  AND w.written_form = s.old_form;

-- 3. Part of speech
CREATE TEMP TABLE parts (id bigint PRIMARY KEY, written_form text, old_part text, new_part text) ON COMMIT DROP;

INSERT INTO parts (id, written_form, old_part, new_part) VALUES
    (1022, 'comment', 'n', 'n / v'),
    (1163, 'fear', 'n', 'n / v'),
    (1318, 'level', 'n', 'n / v'),
    (1775, 'access', 'n', 'n / v'),
    (1792, 'aim', 'n', 'n / v'),
    (1832, 'balance', 'n', 'n / v'),
    (1834, 'ban', 'n', 'n / v'),
    (1837, 'base', 'n', 'n / v'),
    (1849, 'bite', 'v', 'v / n'),
    (1853, 'bomb', 'n', 'n / v'),
    (1883, 'challenge', 'n', 'n / v'),
    (1898, 'click', 'n', 'n / v'),
    (1926, 'contact', 'v', 'v / n'),
    (1931, 'contrast', 'n', 'n / v'),
    (1954, 'damage', 'n', 'n / v'),
    (1982, 'doubt', 'n', 'n / v'),
    (2026, 'exchange', 'n', 'n / v'),
    (2037, 'export', 'n', 'n / v'),
    (2050, 'feature', 'n', 'n / v'),
    (2063, 'flood', 'n', 'n / v'),
    (2066, 'flow', 'n', 'n / v'),
    (2071, 'force', 'n', 'n / v'),
    (2084, 'function', 'n', 'n / v'),
    (2121, 'hint', 'n', 'n / v'),
    (2129, 'host', 'n', 'n / v'),
    (2142, 'import', 'n', 'n / v'),
    (2156, 'influence', 'n', 'n / v'),
    (2178, 'kick', 'v', 'v / n'),
    (2185, 'lack', 'n', 'n / v'),
    (2200, 'limit', 'n', 'n / v'),
    (2236, 'murder', 'n', 'n / v'),
    (2294, 'pin', 'n', 'n / v'),
    (2331, 'queue', 'n', 'n / v'),
    (2335, 'quote', 'n', 'n / v'),
    (2370, 'respect', 'n', 'n / v'),
    (2384, 'roll', 'v', 'v / n'),
    (2420, 'shock', 'n', 'n / v'),
    (2432, 'sink', 'v', 'v / n'),
    (2460, 'spy', 'n', 'n / v'),
    (2492, 'switch', 'n', 'n / v'),
    (7784, 'slap', 'n', 'n / v'),
    (7965, 'update', 'n', 'n / v'),
    (8083, 'graduate', 'n', 'n / v');

UPDATE public.words w
SET part_of_speech = p.new_part
FROM parts p
WHERE w.id = p.id
  AND w.language_id = 1
  AND w.written_form = p.written_form
  AND w.part_of_speech = p.old_part;

-- The "to" of the words above that are a verb first, and of "sack" (0035)
CREATE TEMP TABLE verbs (id bigint PRIMARY KEY, written_form text) ON COMMIT DROP;

INSERT INTO verbs (id, written_form) VALUES
    (402, 'lie'),
    (1783, 'admire'),
    (1784, 'admit'),
    (1787, 'afford'),
    (1806, 'annoy'),
    (1813, 'appreciate'),
    (1815, 'arrest'),
    (1818, 'assist'),
    (1820, 'attach'),
    (1831, 'bake'),
    (1847, 'bend'),
    (1849, 'bite'),
    (1862, 'breathe'),
    (1866, 'burst'),
    (1867, 'bury'),
    (1890, 'cheat'),
    (1908, 'combine'),
    (1919, 'concentrate'),
    (1922, 'confirm'),
    (1923, 'confuse'),
    (1926, 'contact'),
    (1934, 'convince'),
    (1956, 'deal'),
    (1995, 'educate'),
    (2012, 'entertain'),
    (2025, 'examine'),
    (2030, 'expand'),
    (2034, 'explode'),
    (2035, 'explore'),
    (2046, 'fasten'),
    (2075, 'freeze'),
    (2078, 'frighten'),
    (2089, 'gather'),
    (2118, 'highlight'),
    (2120, 'hire'),
    (2132, 'hunt'),
    (2135, 'ignore'),
    (2159, 'injure'),
    (2165, 'invest'),
    (2166, 'investigate'),
    (2178, 'kick'),
    (2188, 'lay'),
    (2207, 'locate'),
    (2259, 'occur'),
    (2330, 'qualify'),
    (2333, 'quit'),
    (2347, 'reflect'),
    (2349, 'reject'),
    (2350, 'relate'),
    (2361, 'remind'),
    (2366, 'represent'),
    (2367, 'require'),
    (2376, 'retire'),
    (2378, 'revise'),
    (2380, 'rise'),
    (2384, 'roll'),
    (2396, 'scan'),
    (2419, 'shoot'),
    (2432, 'sink'),
    (2434, 'skip'),
    (2435, 'slam'),
    (2458, 'spread'),
    (2479, 'suffer'),
    (2483, 'summarize'),
    (2490, 'survive'),
    (2503, 'tend'),
    (2520, 'treat'),
    (8445, 'dislike'),
    (8450, 'pour'),
    (8451, 'feed'),
    (8453, 'apologize'),
    (8458, 'create'),
    (8459, 'remain'),
    (8462, 'fold'),
    (8463, 'translate'),
    (8464, 'decorate'),
    (8465, 'intend'),
    (8466, 'divide'),
    (8473, 'pray'),
    (8474, 'deliver'),
    (8477, 'participate'),
    (8484, 'donate'),
    (8486, 'discuss'),
    (8489, 'shine'),
    (8491, 'encourage'),
    (8492, 'solve'),
    (8495, 'escape'),
    (8496, 'bother'),
    (8498, 'conclude'),
    (8501, 'announce'),
    (8504, 'imagine'),
    (8505, 'attract'),
    (8514, 'persuade'),
    (8516, 'indicate'),
    (8787, 'improve'),
    (8816, 'mix'),
    (8819, 'hang'),
    (8883, 'advise'),
    (9116, 'fry'),
    (13648, 'sack');

UPDATE public.words w
SET article = 'to'
FROM verbs v
WHERE w.id = v.id
  AND w.language_id = 1
  AND w.written_form = v.written_form
  AND w.article IS DISTINCT FROM 'to';

-- 4. Wrong translations, in both directions
DELETE FROM public.word_translations t
USING public.words en, public.words el, (VALUES
    ('dislike', 'αρέσω'),
    ('poison', 'φυσιολογικός'),
    ('lack', 'περίοδος')
) AS v (english, greek)
WHERE en.language_id = 1 AND en.written_form = v.english
  AND el.language_id = 2 AND el.written_form = v.greek
  AND ((t.word_id = en.id AND t.translation_word_id = el.id)
    OR (t.word_id = el.id AND t.translation_word_id = en.id));

-- The copy of the words in the reel subtitles
WITH changed AS (
    SELECT r.id AS old_id, r.kept_id AS id FROM replaced r
    WHERE NOT EXISTS (SELECT 1 FROM public.words w WHERE w.id = r.id)
    UNION
    SELECT kept_id, kept_id FROM replaced
    UNION
    SELECT id, id FROM spellings
    UNION
    SELECT id, id FROM verbs
),
rebuilt AS (
    SELECT d.id, jsonb_agg(
        CASE WHEN jsonb_array_length(COALESCE(s.sentence -> 'tokens', '[]')) = 0 THEN s.sentence
        ELSE jsonb_set(s.sentence, '{tokens}', (
            SELECT jsonb_agg(
                CASE WHEN w.id IS NULL THEN t.token
                ELSE jsonb_set(t.token, '{word}', (t.token -> 'word') || jsonb_build_object(
                    'id', w.id, 'written_form', w.written_form, 'part_of_speech', w.part_of_speech,
                    'article', w.article, 'audio_url', w.audio_url, 'image_url', w.image_url
                )) END
                ORDER BY t.n
            )
            FROM jsonb_array_elements(s.sentence -> 'tokens') WITH ORDINALITY AS t (token, n)
            LEFT JOIN changed c ON c.old_id = (t.token -> 'word' ->> 'id')::bigint
            LEFT JOIN public.words w ON w.id = c.id
        )) END
        ORDER BY s.n
    ) AS sentences_json
    FROM public.dialogues d
    CROSS JOIN LATERAL jsonb_array_elements(d.sentences_json) WITH ORDINALITY AS s (sentence, n)
    GROUP BY d.id
)
UPDATE public.dialogues d
SET sentences_json = r.sentences_json
FROM rebuilt r
WHERE d.id = r.id
  AND d.sentences_json IS DISTINCT FROM r.sentences_json;

COMMIT;
