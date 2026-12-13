-- How much of a language's current level the user has learned, 0-100, for the
-- bar each language has in the app's language sheet.
--
-- Worked out by the app and sent with every sync (/user/sync): it has the
-- current language's words anyway, but not those of the other languages, so
-- it reads this column for them.
--
-- The rows that exist get their value here, with the app's rule: a word is
-- learned from an FSRS stability of 21 days (LEARNED_STABILITY_DAYS in
-- frontend/utils/levelProgress.ts), rounded down. Only when the column is
-- added, so re-running this doesn't overwrite what the app has sent since.

BEGIN;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'user_languages' AND column_name = 'level_percent'
    ) THEN
        RETURN;
    END IF;

    ALTER TABLE public.user_languages
        ADD COLUMN level_percent smallint DEFAULT 0 NOT NULL
        CONSTRAINT user_languages_level_percent_check CHECK (level_percent BETWEEN 0 AND 100);

    UPDATE public.user_languages ul
    SET level_percent = FLOOR(100.0 * learned.count / total.count)
    FROM (
        SELECT uv.user_languages_id, COUNT(*) AS count
        FROM public.user_vocabulary uv
        JOIN public.user_languages l ON l.id = uv.user_languages_id AND l.user_id = uv.user_id
        JOIN public.words w
            ON w.id = uv.word_id
            AND w.language_id = l.learning_language_id
            AND w.level = l.proficiency_level
        WHERE uv.stability >= 21
        GROUP BY uv.user_languages_id
    ) learned, (
        SELECT language_id, level, COUNT(*) AS count
        FROM public.words
        GROUP BY language_id, level
    ) total
    WHERE learned.user_languages_id = ul.id
      AND total.language_id = ul.learning_language_id
      AND total.level = ul.proficiency_level;
END $$;

COMMIT;
