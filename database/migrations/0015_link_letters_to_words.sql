-- Links every letter to its own 'letter' word in the dictionary, completes the
-- Farsi alphabet, and attaches the Farsi letter sounds hosted on the CDN.
--
-- 1. letters.word_id -> words.id. Migration 0013 created one 'letter' word per
--    letter but nothing tied the two rows together, so a letter could only be
--    matched to its word by comparing strings. Two of those strings had
--    already drifted apart on live:
--      fa  letter 'آ ا'  vs word 'الف'
--      el  letter 'σ ς'  vs word 'σ, ς'
--    The word rows are renamed to the letter_sign (ids are kept, so existing
--    translations and user_vocabulary rows stay attached), then word_id is
--    backfilled by exact match.
--
-- 2. Farsi gets the two letters it was missing:
--      'ای ی' - word-initial long "i", the counterpart of the existing 'او و'.
--               With it the long vowels are the standard three: آ ا, او و, ای ی.
--      'ء'    - Hamze, usually taught as the 33rd letter (جزء, شیء, سوءتفاهم).
--    و and ی are both consonants on their own (/v/, /y/) - their vowel roles
--    are covered by 'او و' and 'ای ی'. Live already had و as consonant; ی is
--    aligned to match.
--
-- 3. audio_url for the Farsi letters (and their linked words), pointing at
--    the files uploaded from cdn/letters/ to noamuz/audio/letters/. No
--    recording exists yet for ب, آ ا, اَ or ء; 6.mp3 is uploaded but not yet
--    attributed to a letter.
--
-- Idempotent: every step is guarded, so re-running it is a no-op.

BEGIN;

-- 1a. The column itself. ON DELETE SET NULL: deleting a dictionary word must
--     never delete a letter, so word_id stays nullable.
ALTER TABLE letters
  ADD COLUMN IF NOT EXISTS word_id bigint REFERENCES words(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS letters_word_id_key ON letters (word_id);

-- 1b. Rename the two drifted letter words to their letter_sign.
UPDATE words
SET written_form = 'آ ا'
WHERE part_of_speech = 'letter'
  AND written_form = 'الف'
  AND language_id = (SELECT id FROM languages WHERE code = 'fa');

UPDATE words
SET written_form = 'σ ς'
WHERE part_of_speech = 'letter'
  AND written_form = 'σ, ς'
  AND language_id = (SELECT id FROM languages WHERE code = 'el');

-- 2. Missing Farsi letters and the ی type fix.
UPDATE letters
SET type = 'consonant'
WHERE letter_sign = 'ی'
  AND language_id = (SELECT id FROM languages WHERE code = 'fa');

INSERT INTO letters (letter_sign, type, language_id)
SELECT v.sign, v.type, (SELECT id FROM languages WHERE code = 'fa')
FROM (VALUES
  ('ای ی', 'long_vowel'), -- initial "i"
  ('ء',    'consonant')   -- Hamze
) AS v(sign, type)
WHERE NOT EXISTS (
  SELECT 1 FROM letters l
  WHERE l.letter_sign = v.sign
    AND l.language_id = (SELECT id FROM languages WHERE code = 'fa')
);

-- 1c. Create a 'letter' word for any letter that still has none (the two new
--     Farsi letters), appended after the language's current max word id like
--     migration 0013 did.
INSERT INTO words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT
  (SELECT MAX(w.id) FROM words w WHERE w.language_id = l.language_id)
    + ROW_NUMBER() OVER (PARTITION BY l.language_id ORDER BY l.id),
  l.letter_sign,
  'letter',
  NULL,
  NULL,
  l.language_id,
  'N',
  NULL
FROM letters l
WHERE NOT EXISTS (
  SELECT 1 FROM words w
  WHERE w.language_id = l.language_id
    AND w.part_of_speech = 'letter'
    AND w.written_form = l.letter_sign
)
ORDER BY l.language_id, l.id;

-- 1d. Backfill word_id by exact match.
UPDATE letters l
SET word_id = w.id
FROM words w
WHERE l.word_id IS NULL
  AND w.language_id = l.language_id
  AND w.part_of_speech = 'letter'
  AND w.written_form = l.letter_sign;

-- 3. Farsi letter sounds.
UPDATE letters l
SET audio_url = 'https://media.glosy.gr/noamuz/audio/letters/' || v.file
FROM (VALUES
  ('پ', 'p.mp3'),
  ('ت', 't.mp3'),
  ('ث', 's-senoghte.mp3'),
  ('ج', 'jim.mp3'),
  ('چ', 'ch.mp3'),
  ('ح', 'h-jim.mp3'),
  ('خ', 'kh.mp3'),
  ('د', 'd.mp3'),
  ('ذ', 'de-ze.mp3'),
  ('ر', 'r.mp3'),
  ('ز', 'z.mp3'),
  ('ژ', 'zh.mp3'),
  ('س', 's.mp3'),
  ('ش', 'sh.mp3'),
  ('ص', 'sad.mp3'),
  ('ض', 'zad.mp3'),
  ('ط', 't-daste-dar.mp3'),
  ('ظ', 'z-daste-dar.mp3'),
  ('ع', 'ayn.mp3'),
  ('غ', 'ghayn.mp3'),
  ('ف', 'f.mp3'),
  ('ق', 'gh.mp3'),
  ('ک', 'k.mp3'),
  ('گ', 'g.mp3'),
  ('ل', 'l.mp3'),
  ('م', 'm.mp3'),
  ('ن', 'n.mp3'),
  ('و', 'v.mp3'),
  ('ه', 'h.mp3'),
  ('ی', 'y.mp3'),
  ('اِ ِ', 'e.mp3'),
  ('اُ ُ', 'o.mp3'),
  ('او و', 'u.mp3'),
  ('ای ی', 'i.mp3')
) AS v(sign, file)
WHERE l.letter_sign = v.sign
  AND l.language_id = (SELECT id FROM languages WHERE code = 'fa');

-- The linked dictionary word plays the same sound.
UPDATE words w
SET audio_url = l.audio_url
FROM letters l
WHERE l.word_id = w.id
  AND l.audio_url IS NOT NULL
  AND w.audio_url IS DISTINCT FROM l.audio_url;

COMMIT;
