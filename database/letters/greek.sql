-- Greek alphabet (alpha-omega). Sigma's final form (ς) is stored with σ as one row.
-- metadata holds the teaching data (name, sound, note, section, forms) - see
-- migrations/0018_add_letter_metadata.sql. word_id is looked up from the
-- language's 'letter' word, so load the dictionaries (database/words/) first.
INSERT INTO letters (letter_sign, type, language_id, audio_url, metadata, image_url, word_id)
SELECT v.*, w.id
FROM (VALUES
('α', 'vowel', 2, NULL, '{"name": "άλφα", "roman_name": "Alpha", "transliteration": "a", "ipa": "a", "sound_hint": "a in \"father\"", "section": "alphabet", "forms": ["Α", "α"]}'::jsonb, NULL),
('β', 'consonant', 2, NULL, '{"name": "βήτα", "roman_name": "Beta", "transliteration": "v", "ipa": "v", "sound_hint": "v in \"very\"", "section": "alphabet", "forms": ["Β", "β"]}'::jsonb, NULL),
('γ', 'consonant', 2, NULL, '{"name": "γάμμα", "roman_name": "Gamma", "transliteration": "g / y", "ipa": "ɣ", "sound_hint": "a soft g; like \"y\" in \"yes\" before ε, ι", "section": "alphabet", "forms": ["Γ", "γ"]}'::jsonb, NULL),
('δ', 'consonant', 2, NULL, '{"name": "δέλτα", "roman_name": "Delta", "transliteration": "d", "ipa": "ð", "sound_hint": "th in \"this\"", "section": "alphabet", "forms": ["Δ", "δ"]}'::jsonb, NULL),
('ε', 'vowel', 2, NULL, '{"name": "έψιλον", "roman_name": "Epsilon", "transliteration": "e", "ipa": "e", "sound_hint": "e in \"get\"", "section": "alphabet", "forms": ["Ε", "ε"]}'::jsonb, NULL),
('ζ', 'consonant', 2, NULL, '{"name": "ζήτα", "roman_name": "Zeta", "transliteration": "z", "ipa": "z", "sound_hint": "z in \"zoo\"", "section": "alphabet", "forms": ["Ζ", "ζ"]}'::jsonb, NULL),
('η', 'vowel', 2, NULL, '{"name": "ήτα", "roman_name": "Eta", "transliteration": "i", "ipa": "i", "sound_hint": "ee in \"see\"", "section": "alphabet", "forms": ["Η", "η"]}'::jsonb, NULL),
('θ', 'consonant', 2, NULL, '{"name": "θήτα", "roman_name": "Theta", "transliteration": "th", "ipa": "θ", "sound_hint": "th in \"think\"", "section": "alphabet", "forms": ["Θ", "θ"]}'::jsonb, NULL),
('ι', 'vowel', 2, NULL, '{"name": "γιώτα", "roman_name": "Iota", "transliteration": "i", "ipa": "i", "sound_hint": "ee in \"see\"", "section": "alphabet", "forms": ["Ι", "ι"]}'::jsonb, NULL),
('κ', 'consonant', 2, NULL, '{"name": "κάππα", "roman_name": "Kappa", "transliteration": "k", "ipa": "k", "sound_hint": "k in \"kite\"", "section": "alphabet", "forms": ["Κ", "κ"]}'::jsonb, NULL),
('λ', 'consonant', 2, NULL, '{"name": "λάμδα", "roman_name": "Lambda", "transliteration": "l", "ipa": "l", "sound_hint": "l in \"let\"", "section": "alphabet", "forms": ["Λ", "λ"]}'::jsonb, NULL),
('μ', 'consonant', 2, NULL, '{"name": "μι", "roman_name": "Mu", "transliteration": "m", "ipa": "m", "sound_hint": "m in \"milk\"", "section": "alphabet", "forms": ["Μ", "μ"]}'::jsonb, NULL),
('ν', 'consonant', 2, NULL, '{"name": "νι", "roman_name": "Nu", "transliteration": "n", "ipa": "n", "sound_hint": "n in \"nice\"", "section": "alphabet", "forms": ["Ν", "ν"]}'::jsonb, NULL),
('ξ', 'consonant', 2, NULL, '{"name": "ξι", "roman_name": "Xi", "transliteration": "x", "ipa": "ks", "sound_hint": "x in \"box\"", "section": "alphabet", "forms": ["Ξ", "ξ"]}'::jsonb, NULL),
('ο', 'vowel', 2, NULL, '{"name": "όμικρον", "roman_name": "Omicron", "transliteration": "o", "ipa": "o", "sound_hint": "o in \"more\"", "section": "alphabet", "forms": ["Ο", "ο"]}'::jsonb, NULL),
('π', 'consonant', 2, NULL, '{"name": "πι", "roman_name": "Pi", "transliteration": "p", "ipa": "p", "sound_hint": "p in \"pen\"", "section": "alphabet", "forms": ["Π", "π"]}'::jsonb, NULL),
('ρ', 'consonant', 2, NULL, '{"name": "ρο", "roman_name": "Rho", "transliteration": "r", "ipa": "r", "sound_hint": "rolled r", "section": "alphabet", "forms": ["Ρ", "ρ"]}'::jsonb, NULL),
('σ ς', 'consonant', 2, NULL, '{"name": "σίγμα", "roman_name": "Sigma", "transliteration": "s", "ipa": "s", "sound_hint": "s in \"sad\"", "note": "ς is used only at the end of a word, σ everywhere else.", "section": "alphabet", "forms": ["Σ", "σ", "ς"]}'::jsonb, NULL),
('τ', 'consonant', 2, NULL, '{"name": "ταυ", "roman_name": "Tau", "transliteration": "t", "ipa": "t", "sound_hint": "t in \"ten\"", "section": "alphabet", "forms": ["Τ", "τ"]}'::jsonb, NULL),
('υ', 'vowel', 2, NULL, '{"name": "ύψιλον", "roman_name": "Upsilon", "transliteration": "y / i", "ipa": "i", "sound_hint": "ee in \"see\"", "section": "alphabet", "forms": ["Υ", "υ"]}'::jsonb, NULL),
('φ', 'consonant', 2, NULL, '{"name": "φι", "roman_name": "Phi", "transliteration": "f", "ipa": "f", "sound_hint": "f in \"food\"", "section": "alphabet", "forms": ["Φ", "φ"]}'::jsonb, NULL),
('χ', 'consonant', 2, NULL, '{"name": "χι", "roman_name": "Chi", "transliteration": "ch", "ipa": "x", "sound_hint": "ch in Scottish \"loch\"", "section": "alphabet", "forms": ["Χ", "χ"]}'::jsonb, NULL),
('ψ', 'consonant', 2, NULL, '{"name": "ψι", "roman_name": "Psi", "transliteration": "ps", "ipa": "ps", "sound_hint": "ps in \"lapse\"", "section": "alphabet", "forms": ["Ψ", "ψ"]}'::jsonb, NULL),
('ω', 'vowel', 2, NULL, '{"name": "ωμέγα", "roman_name": "Omega", "transliteration": "o", "ipa": "o", "sound_hint": "o in \"more\"", "section": "alphabet", "forms": ["Ω", "ω"]}'::jsonb, NULL)
) AS v(letter_sign, type, language_id, audio_url, metadata, image_url)
JOIN words w
  ON w.language_id = v.language_id
 AND w.part_of_speech = 'letter'
 AND w.written_form = v.letter_sign;
