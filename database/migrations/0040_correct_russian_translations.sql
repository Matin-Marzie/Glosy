-- Swaps back the Russian translations of two Greek words that had each other's:
-- μυστικιστικός is "мистический", and για λίγο is "ненадолго" and "некоторое
-- время".
--
-- database/translations/greek/russian.sql is corrected too, but running it again
-- only adds rows, so it wouldn't take the wrong ones out. Running this again
-- changes nothing.

BEGIN;

UPDATE public.word_translations t
SET word_id = v.right_id
FROM (VALUES
    (153091, 153099, 'ненадолго'),
    (153091, 153099, 'некоторое время'),
    (153099, 153091, 'мистический')
) AS v (wrong_id, right_id, text)
WHERE t.word_id = v.wrong_id
  AND t.text = v.text
  AND t.text_language_id = (SELECT id FROM public.languages WHERE code = 'ru');

COMMIT;
