-- English alphabet (a-z).
-- metadata holds the teaching data (name, sound, note, section, forms) - see
-- migrations/0018_add_letter_metadata.sql. word_id is looked up from the
-- language's 'letter' word, so load the dictionaries (database/words/) first.
INSERT INTO letters (letter_sign, type, language_id, audio_url, metadata, image_url, word_id)
SELECT v.*, w.id
FROM (VALUES
('a', 'vowel', 1, NULL, '{"name": "a", "roman_name": "a", "transliteration": "a", "section": "alphabet", "forms": ["A", "a"]}'::jsonb, NULL),
('b', 'consonant', 1, NULL, '{"name": "bee", "roman_name": "bee", "transliteration": "b", "section": "alphabet", "forms": ["B", "b"]}'::jsonb, NULL),
('c', 'consonant', 1, NULL, '{"name": "cee", "roman_name": "cee", "transliteration": "c", "section": "alphabet", "forms": ["C", "c"]}'::jsonb, NULL),
('d', 'consonant', 1, NULL, '{"name": "dee", "roman_name": "dee", "transliteration": "d", "section": "alphabet", "forms": ["D", "d"]}'::jsonb, NULL),
('e', 'vowel', 1, NULL, '{"name": "e", "roman_name": "e", "transliteration": "e", "section": "alphabet", "forms": ["E", "e"]}'::jsonb, NULL),
('f', 'consonant', 1, NULL, '{"name": "ef", "roman_name": "ef", "transliteration": "f", "section": "alphabet", "forms": ["F", "f"]}'::jsonb, NULL),
('g', 'consonant', 1, NULL, '{"name": "gee", "roman_name": "gee", "transliteration": "g", "section": "alphabet", "forms": ["G", "g"]}'::jsonb, NULL),
('h', 'consonant', 1, NULL, '{"name": "aitch", "roman_name": "aitch", "transliteration": "h", "section": "alphabet", "forms": ["H", "h"]}'::jsonb, NULL),
('i', 'vowel', 1, NULL, '{"name": "i", "roman_name": "i", "transliteration": "i", "section": "alphabet", "forms": ["I", "i"]}'::jsonb, NULL),
('j', 'consonant', 1, NULL, '{"name": "jay", "roman_name": "jay", "transliteration": "j", "section": "alphabet", "forms": ["J", "j"]}'::jsonb, NULL),
('k', 'consonant', 1, NULL, '{"name": "kay", "roman_name": "kay", "transliteration": "k", "section": "alphabet", "forms": ["K", "k"]}'::jsonb, NULL),
('l', 'consonant', 1, NULL, '{"name": "el", "roman_name": "el", "transliteration": "l", "section": "alphabet", "forms": ["L", "l"]}'::jsonb, NULL),
('m', 'consonant', 1, NULL, '{"name": "em", "roman_name": "em", "transliteration": "m", "section": "alphabet", "forms": ["M", "m"]}'::jsonb, NULL),
('n', 'consonant', 1, NULL, '{"name": "en", "roman_name": "en", "transliteration": "n", "section": "alphabet", "forms": ["N", "n"]}'::jsonb, NULL),
('o', 'vowel', 1, NULL, '{"name": "o", "roman_name": "o", "transliteration": "o", "section": "alphabet", "forms": ["O", "o"]}'::jsonb, NULL),
('p', 'consonant', 1, NULL, '{"name": "pee", "roman_name": "pee", "transliteration": "p", "section": "alphabet", "forms": ["P", "p"]}'::jsonb, NULL),
('q', 'consonant', 1, NULL, '{"name": "cue", "roman_name": "cue", "transliteration": "q", "section": "alphabet", "forms": ["Q", "q"]}'::jsonb, NULL),
('r', 'consonant', 1, NULL, '{"name": "ar", "roman_name": "ar", "transliteration": "r", "section": "alphabet", "forms": ["R", "r"]}'::jsonb, NULL),
('s', 'consonant', 1, NULL, '{"name": "ess", "roman_name": "ess", "transliteration": "s", "section": "alphabet", "forms": ["S", "s"]}'::jsonb, NULL),
('t', 'consonant', 1, NULL, '{"name": "tee", "roman_name": "tee", "transliteration": "t", "section": "alphabet", "forms": ["T", "t"]}'::jsonb, NULL),
('u', 'vowel', 1, NULL, '{"name": "u", "roman_name": "u", "transliteration": "u", "section": "alphabet", "forms": ["U", "u"]}'::jsonb, NULL),
('v', 'consonant', 1, NULL, '{"name": "vee", "roman_name": "vee", "transliteration": "v", "section": "alphabet", "forms": ["V", "v"]}'::jsonb, NULL),
('w', 'consonant', 1, NULL, '{"name": "double-u", "roman_name": "double-u", "transliteration": "w", "section": "alphabet", "forms": ["W", "w"]}'::jsonb, NULL),
('x', 'consonant', 1, NULL, '{"name": "ex", "roman_name": "ex", "transliteration": "x", "section": "alphabet", "forms": ["X", "x"]}'::jsonb, NULL),
('y', 'consonant', 1, NULL, '{"name": "wy", "roman_name": "wy", "transliteration": "y", "section": "alphabet", "forms": ["Y", "y"]}'::jsonb, NULL),
('z', 'consonant', 1, NULL, '{"name": "zed / zee", "roman_name": "zed / zee", "transliteration": "z", "section": "alphabet", "forms": ["Z", "z"]}'::jsonb, NULL)
) AS v(letter_sign, type, language_id, audio_url, metadata, image_url)
JOIN words w
  ON w.language_id = v.language_id
 AND w.part_of_speech = 'letter'
 AND w.written_form = v.letter_sign;
