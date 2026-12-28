-- Gives existing accounts the new review dates of words they already knew when
-- they chose their level (addByProficiencyLevel in
-- backend/models/userVocabularyModel.js):
--   1 level below the user's  -> 60 to 120 days
--   2 levels below            -> 120 to 180 days
--   3 or more below           -> 365 days, which the app counts as learned
--                                (from 180 days): never reviewed again
--
-- Only words seeded and never reviewed since: in Review state (2) with no
-- review. Everything the user answered keeps its own schedule.
--
-- The days are counted from now and not from when the word was seeded, or the
-- older accounts would find most of these words due at once.
--
-- Only raises: words already at their range or above it are skipped, so
-- running this again changes nothing.
--
-- Phones get the new values the next time they read the vocabulary: on login,
-- when switching language, or by the app's daily refresh.

BEGIN;

WITH levels AS (
    SELECT level, position
    FROM unnest(ARRAY['N', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'EX']) WITH ORDINALITY AS l(level, position)
),
ranges (distance, min_stability, max_stability) AS (
    VALUES (1, 60, 120), (2, 120, 180), (3, 365, 365)
),
-- MATERIALIZED, so the random stability is picked once per word and the date
-- matches it
seeded AS MATERIALIZED (
    SELECT uv.id,
        r.min_stability + random() * (r.max_stability - r.min_stability) AS stability
    FROM public.user_vocabulary uv
    JOIN public.user_languages ul ON ul.id = uv.user_languages_id AND ul.user_id = uv.user_id
    JOIN public.words w ON w.id = uv.word_id AND w.language_id = ul.learning_language_id
    JOIN levels user_level ON user_level.level = ul.proficiency_level::text
    JOIN levels word_level ON word_level.level = w.level::text
    JOIN ranges r ON r.distance = LEAST(user_level.position - word_level.position, 3)
    WHERE uv.review_count = 0
      AND uv.fsrs_state = 2
      AND uv.stability < r.min_stability
)
UPDATE public.user_vocabulary uv
SET stability = seeded.stability,
    next_review_at = now() + INTERVAL '1 day' * seeded.stability,
    updated_at = now()
FROM seeded
WHERE uv.id = seeded.id;

COMMIT;
