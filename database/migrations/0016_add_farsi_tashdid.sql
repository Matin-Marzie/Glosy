-- Adds Tashdid (ّ), the mark that doubles a consonant (بَچّه), to the Farsi
-- letters, shown with a tatweel ('ـّ') because the bare mark has nothing to
-- sit on. It isn't a letter or a vowel, so letters.type gains 'sign'.
-- Like every letter it gets its own 'letter' word and word_id (see 0015).
--
-- Idempotent: every step is guarded, so re-running it is a no-op.

BEGIN;

ALTER TABLE letters DROP CONSTRAINT letters_type_check;
ALTER TABLE letters
  ADD CONSTRAINT letters_type_check
  CHECK (type = ANY (ARRAY['vowel', 'consonant', 'short_vowel', 'long_vowel', 'sign']));

INSERT INTO letters (letter_sign, type, language_id)
SELECT 'ـّ', 'sign', (SELECT id FROM languages WHERE code = 'fa')
WHERE NOT EXISTS (
  SELECT 1 FROM letters
  WHERE letter_sign = 'ـّ'
    AND language_id = (SELECT id FROM languages WHERE code = 'fa')
);

INSERT INTO words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT
  (SELECT MAX(w.id) FROM words w WHERE w.language_id = l.language_id) + 1,
  l.letter_sign, 'letter', NULL, NULL, l.language_id, 'N', NULL
FROM letters l
WHERE l.letter_sign = 'ـّ'
  AND l.language_id = (SELECT id FROM languages WHERE code = 'fa')
  AND NOT EXISTS (
    SELECT 1 FROM words w
    WHERE w.language_id = l.language_id
      AND w.part_of_speech = 'letter'
      AND w.written_form = l.letter_sign
  );

UPDATE letters l
SET word_id = w.id
FROM words w
WHERE l.word_id IS NULL
  AND w.language_id = l.language_id
  AND w.part_of_speech = 'letter'
  AND w.written_form = l.letter_sign;

COMMIT;
