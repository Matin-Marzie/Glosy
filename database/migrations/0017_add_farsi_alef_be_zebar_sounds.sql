-- Sounds for the three Farsi letters that had no recording when 0015 linked
-- the rest: Alef ('آ ا', aa.mp3), Be ('ب', b.mp3) and Zebar ('اَ َ', a.mp3),
-- uploaded to the same CDN folder. The letter's linked dictionary word gets
-- the same sound, as in 0015.
--
-- Idempotent: re-running it sets the same values.

BEGIN;

UPDATE letters l
SET audio_url = 'https://media.glosy.gr/noamuz/audio/letters/' || v.file
FROM (VALUES
  ('آ ا', 'aa.mp3'),
  ('ب', 'b.mp3'),
  ('اَ َ', 'a.mp3')
) AS v(sign, file)
WHERE l.letter_sign = v.sign
  AND l.language_id = (SELECT id FROM languages WHERE code = 'fa');

UPDATE words w
SET audio_url = l.audio_url
FROM letters l
WHERE l.word_id = w.id
  AND l.audio_url IS NOT NULL
  AND w.audio_url IS DISTINCT FROM l.audio_url;

COMMIT;
