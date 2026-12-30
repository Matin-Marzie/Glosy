-- Takes "to" out of the written form of the last 20 English verbs that had it
-- (see 0036): "to set" is now "set", with "to" as its article.
--
-- These verbs mean something else than the plain word ("set" is θέτω, and also
-- σύνολο), so they aren't merged with it. Both records stay, with their own
-- level, translations and review progress. This is an exception to 0027, which
-- left one record for each written form.
--
-- Words are matched on id and written form, so running it again changes nothing.

BEGIN;

CREATE TEMP TABLE verbs (id bigint PRIMARY KEY, old_form text, new_form text) ON COMMIT DROP;

INSERT INTO verbs (id, old_form, new_form) VALUES
    (1851, 'to block', 'block'),
    (1852, 'to board', 'board'),
    (1912, 'to commit', 'commit'),
    (2039, 'to face', 'face'),
    (2043, 'to fancy', 'fancy'),
    (2057, 'to file', 'file'),
    (2169, 'to iron', 'iron'),
    (2254, 'to note', 'note'),
    (2306, 'to point', 'point'),
    (2356, 'to release', 'release'),
    (2391, 'to rule', 'rule'),
    (2407, 'to set', 'set'),
    (2416, 'to shift', 'shift'),
    (2447, 'to sort', 'sort'),
    (2457, 'to spot', 'spot'),
    (2466, 'to state', 'state'),
    (2468, 'to stick', 'stick'),
    (2470, 'to store', 'store'),
    (2480, 'to suit', 'suit'),
    (2526, 'to type', 'type');

UPDATE public.words w
SET written_form = v.new_form, article = 'to'
FROM verbs v
WHERE w.id = v.id
  AND w.language_id = 1
  AND w.written_form = v.old_form;

-- The copy of the words in the reel subtitles
WITH rebuilt AS (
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
            LEFT JOIN public.words w ON w.id = (t.token -> 'word' ->> 'id')::bigint
                AND w.id IN (SELECT id FROM verbs)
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
