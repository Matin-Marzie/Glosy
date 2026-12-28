-- Lets a translation be plain text instead of a link to a word.
--
-- Until now a translation had to point to a row in words. So that a Farsi
-- learner sees "Alef" for the letter الف, "Alef" had to exist as an English word,
-- and people learning English got it in their word list too.
--
-- A row now has one of these, never both:
-- - translation_word_id: a word of the dictionary, as before
-- - text and text_language_id: a translation that isn't a word to learn, such
--   as the name of another language's letter
--
-- Ordinary words should stay linked, so their spelling is kept in one place.
--
-- Run this before deploying the backend that reads the new columns. The backend
-- before it keeps working: no existing row changes. Running it again changes
-- nothing.

BEGIN;

ALTER TABLE public.word_translations
    ALTER COLUMN translation_word_id DROP NOT NULL,
    ADD COLUMN IF NOT EXISTS text text,
    ADD COLUMN IF NOT EXISTS text_language_id bigint;

ALTER TABLE public.word_translations
    DROP CONSTRAINT IF EXISTS word_translations_text_language_id_fkey,
    DROP CONSTRAINT IF EXISTS word_translations_word_or_text_check;

ALTER TABLE public.word_translations
    ADD CONSTRAINT word_translations_text_language_id_fkey
        FOREIGN KEY (text_language_id) REFERENCES public.languages(id) ON DELETE CASCADE,
    ADD CONSTRAINT word_translations_word_or_text_check CHECK (
        (translation_word_id IS NOT NULL AND text IS NULL AND text_language_id IS NULL)
        OR (translation_word_id IS NULL AND text IS NOT NULL AND btrim(text) <> '' AND text_language_id IS NOT NULL)
    );

-- The same text can't be added to a word twice
CREATE UNIQUE INDEX IF NOT EXISTS word_translations_word_id_text_key
    ON public.word_translations (word_id, text_language_id, text)
    WHERE text IS NOT NULL;

COMMIT;
