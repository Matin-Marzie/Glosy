-- Moves the letters' teaching data into the database, so the app fetches
-- (and caches) it instead of shipping it in its code. It goes in one jsonb
-- column, `metadata`, with these keys (all optional):
--   name, roman_name  - the letter's name, in the language and in Latin letters
--   transliteration   - how the sound is written in Latin letters
--   ipa               - the sound in IPA; letters of a language with the same
--                       ipa sound the same (ت/ط, س/ص/ث, η/ι/υ, ...)
--   sound_hint        - the sound described with an English example
--   note              - a tip for learners
--   section           - the group the Letters screen shows it in:
--                       alphabet | vowel_signs | extra
--   forms             - the written shapes: Farsi alone/start/middle/end
--                       (ب بـ ـبـ ـب), Greek/English capital/small (Σ σ ς, A a)
-- Tashdid's image_url points at a drawing of the mark, since fonts render it
-- too small to see on Android.
--
-- Idempotent: re-running it sets the same values.

BEGIN;

ALTER TABLE letters
  ADD COLUMN IF NOT EXISTS metadata jsonb DEFAULT '{}'::jsonb NOT NULL;

UPDATE letters l
SET metadata = v.metadata,
    image_url = v.image_url
FROM (VALUES
  ('en', 'a', '{"name": "a", "roman_name": "a", "transliteration": "a", "section": "alphabet", "forms": ["A", "a"]}'::jsonb, NULL),
  ('en', 'b', '{"name": "bee", "roman_name": "bee", "transliteration": "b", "section": "alphabet", "forms": ["B", "b"]}'::jsonb, NULL),
  ('en', 'c', '{"name": "cee", "roman_name": "cee", "transliteration": "c", "section": "alphabet", "forms": ["C", "c"]}'::jsonb, NULL),
  ('en', 'd', '{"name": "dee", "roman_name": "dee", "transliteration": "d", "section": "alphabet", "forms": ["D", "d"]}'::jsonb, NULL),
  ('en', 'e', '{"name": "e", "roman_name": "e", "transliteration": "e", "section": "alphabet", "forms": ["E", "e"]}'::jsonb, NULL),
  ('en', 'f', '{"name": "ef", "roman_name": "ef", "transliteration": "f", "section": "alphabet", "forms": ["F", "f"]}'::jsonb, NULL),
  ('en', 'g', '{"name": "gee", "roman_name": "gee", "transliteration": "g", "section": "alphabet", "forms": ["G", "g"]}'::jsonb, NULL),
  ('en', 'h', '{"name": "aitch", "roman_name": "aitch", "transliteration": "h", "section": "alphabet", "forms": ["H", "h"]}'::jsonb, NULL),
  ('en', 'i', '{"name": "i", "roman_name": "i", "transliteration": "i", "section": "alphabet", "forms": ["I", "i"]}'::jsonb, NULL),
  ('en', 'j', '{"name": "jay", "roman_name": "jay", "transliteration": "j", "section": "alphabet", "forms": ["J", "j"]}'::jsonb, NULL),
  ('en', 'k', '{"name": "kay", "roman_name": "kay", "transliteration": "k", "section": "alphabet", "forms": ["K", "k"]}'::jsonb, NULL),
  ('en', 'l', '{"name": "el", "roman_name": "el", "transliteration": "l", "section": "alphabet", "forms": ["L", "l"]}'::jsonb, NULL),
  ('en', 'm', '{"name": "em", "roman_name": "em", "transliteration": "m", "section": "alphabet", "forms": ["M", "m"]}'::jsonb, NULL),
  ('en', 'n', '{"name": "en", "roman_name": "en", "transliteration": "n", "section": "alphabet", "forms": ["N", "n"]}'::jsonb, NULL),
  ('en', 'o', '{"name": "o", "roman_name": "o", "transliteration": "o", "section": "alphabet", "forms": ["O", "o"]}'::jsonb, NULL),
  ('en', 'p', '{"name": "pee", "roman_name": "pee", "transliteration": "p", "section": "alphabet", "forms": ["P", "p"]}'::jsonb, NULL),
  ('en', 'q', '{"name": "cue", "roman_name": "cue", "transliteration": "q", "section": "alphabet", "forms": ["Q", "q"]}'::jsonb, NULL),
  ('en', 'r', '{"name": "ar", "roman_name": "ar", "transliteration": "r", "section": "alphabet", "forms": ["R", "r"]}'::jsonb, NULL),
  ('en', 's', '{"name": "ess", "roman_name": "ess", "transliteration": "s", "section": "alphabet", "forms": ["S", "s"]}'::jsonb, NULL),
  ('en', 't', '{"name": "tee", "roman_name": "tee", "transliteration": "t", "section": "alphabet", "forms": ["T", "t"]}'::jsonb, NULL),
  ('en', 'u', '{"name": "u", "roman_name": "u", "transliteration": "u", "section": "alphabet", "forms": ["U", "u"]}'::jsonb, NULL),
  ('en', 'v', '{"name": "vee", "roman_name": "vee", "transliteration": "v", "section": "alphabet", "forms": ["V", "v"]}'::jsonb, NULL),
  ('en', 'w', '{"name": "double-u", "roman_name": "double-u", "transliteration": "w", "section": "alphabet", "forms": ["W", "w"]}'::jsonb, NULL),
  ('en', 'x', '{"name": "ex", "roman_name": "ex", "transliteration": "x", "section": "alphabet", "forms": ["X", "x"]}'::jsonb, NULL),
  ('en', 'y', '{"name": "wy", "roman_name": "wy", "transliteration": "y", "section": "alphabet", "forms": ["Y", "y"]}'::jsonb, NULL),
  ('en', 'z', '{"name": "zed / zee", "roman_name": "zed / zee", "transliteration": "z", "section": "alphabet", "forms": ["Z", "z"]}'::jsonb, NULL),
  ('el', 'α', '{"name": "άλφα", "roman_name": "Alpha", "transliteration": "a", "ipa": "a", "sound_hint": "a in \"father\"", "section": "alphabet", "forms": ["Α", "α"]}'::jsonb, NULL),
  ('el', 'β', '{"name": "βήτα", "roman_name": "Beta", "transliteration": "v", "ipa": "v", "sound_hint": "v in \"very\"", "section": "alphabet", "forms": ["Β", "β"]}'::jsonb, NULL),
  ('el', 'γ', '{"name": "γάμμα", "roman_name": "Gamma", "transliteration": "g / y", "ipa": "ɣ", "sound_hint": "a soft g; like \"y\" in \"yes\" before ε, ι", "section": "alphabet", "forms": ["Γ", "γ"]}'::jsonb, NULL),
  ('el', 'δ', '{"name": "δέλτα", "roman_name": "Delta", "transliteration": "d", "ipa": "ð", "sound_hint": "th in \"this\"", "section": "alphabet", "forms": ["Δ", "δ"]}'::jsonb, NULL),
  ('el', 'ε', '{"name": "έψιλον", "roman_name": "Epsilon", "transliteration": "e", "ipa": "e", "sound_hint": "e in \"get\"", "section": "alphabet", "forms": ["Ε", "ε"]}'::jsonb, NULL),
  ('el', 'ζ', '{"name": "ζήτα", "roman_name": "Zeta", "transliteration": "z", "ipa": "z", "sound_hint": "z in \"zoo\"", "section": "alphabet", "forms": ["Ζ", "ζ"]}'::jsonb, NULL),
  ('el', 'η', '{"name": "ήτα", "roman_name": "Eta", "transliteration": "i", "ipa": "i", "sound_hint": "ee in \"see\"", "section": "alphabet", "forms": ["Η", "η"]}'::jsonb, NULL),
  ('el', 'θ', '{"name": "θήτα", "roman_name": "Theta", "transliteration": "th", "ipa": "θ", "sound_hint": "th in \"think\"", "section": "alphabet", "forms": ["Θ", "θ"]}'::jsonb, NULL),
  ('el', 'ι', '{"name": "γιώτα", "roman_name": "Iota", "transliteration": "i", "ipa": "i", "sound_hint": "ee in \"see\"", "section": "alphabet", "forms": ["Ι", "ι"]}'::jsonb, NULL),
  ('el', 'κ', '{"name": "κάππα", "roman_name": "Kappa", "transliteration": "k", "ipa": "k", "sound_hint": "k in \"kite\"", "section": "alphabet", "forms": ["Κ", "κ"]}'::jsonb, NULL),
  ('el', 'λ', '{"name": "λάμδα", "roman_name": "Lambda", "transliteration": "l", "ipa": "l", "sound_hint": "l in \"let\"", "section": "alphabet", "forms": ["Λ", "λ"]}'::jsonb, NULL),
  ('el', 'μ', '{"name": "μι", "roman_name": "Mu", "transliteration": "m", "ipa": "m", "sound_hint": "m in \"milk\"", "section": "alphabet", "forms": ["Μ", "μ"]}'::jsonb, NULL),
  ('el', 'ν', '{"name": "νι", "roman_name": "Nu", "transliteration": "n", "ipa": "n", "sound_hint": "n in \"nice\"", "section": "alphabet", "forms": ["Ν", "ν"]}'::jsonb, NULL),
  ('el', 'ξ', '{"name": "ξι", "roman_name": "Xi", "transliteration": "x", "ipa": "ks", "sound_hint": "x in \"box\"", "section": "alphabet", "forms": ["Ξ", "ξ"]}'::jsonb, NULL),
  ('el', 'ο', '{"name": "όμικρον", "roman_name": "Omicron", "transliteration": "o", "ipa": "o", "sound_hint": "o in \"more\"", "section": "alphabet", "forms": ["Ο", "ο"]}'::jsonb, NULL),
  ('el', 'π', '{"name": "πι", "roman_name": "Pi", "transliteration": "p", "ipa": "p", "sound_hint": "p in \"pen\"", "section": "alphabet", "forms": ["Π", "π"]}'::jsonb, NULL),
  ('el', 'ρ', '{"name": "ρο", "roman_name": "Rho", "transliteration": "r", "ipa": "r", "sound_hint": "rolled r", "section": "alphabet", "forms": ["Ρ", "ρ"]}'::jsonb, NULL),
  ('el', 'σ ς', '{"name": "σίγμα", "roman_name": "Sigma", "transliteration": "s", "ipa": "s", "sound_hint": "s in \"sad\"", "note": "ς is used only at the end of a word, σ everywhere else.", "section": "alphabet", "forms": ["Σ", "σ", "ς"]}'::jsonb, NULL),
  ('el', 'τ', '{"name": "ταυ", "roman_name": "Tau", "transliteration": "t", "ipa": "t", "sound_hint": "t in \"ten\"", "section": "alphabet", "forms": ["Τ", "τ"]}'::jsonb, NULL),
  ('el', 'υ', '{"name": "ύψιλον", "roman_name": "Upsilon", "transliteration": "y / i", "ipa": "i", "sound_hint": "ee in \"see\"", "section": "alphabet", "forms": ["Υ", "υ"]}'::jsonb, NULL),
  ('el', 'φ', '{"name": "φι", "roman_name": "Phi", "transliteration": "f", "ipa": "f", "sound_hint": "f in \"food\"", "section": "alphabet", "forms": ["Φ", "φ"]}'::jsonb, NULL),
  ('el', 'χ', '{"name": "χι", "roman_name": "Chi", "transliteration": "ch", "ipa": "x", "sound_hint": "ch in Scottish \"loch\"", "section": "alphabet", "forms": ["Χ", "χ"]}'::jsonb, NULL),
  ('el', 'ψ', '{"name": "ψι", "roman_name": "Psi", "transliteration": "ps", "ipa": "ps", "sound_hint": "ps in \"lapse\"", "section": "alphabet", "forms": ["Ψ", "ψ"]}'::jsonb, NULL),
  ('el', 'ω', '{"name": "ωμέγα", "roman_name": "Omega", "transliteration": "o", "ipa": "o", "sound_hint": "o in \"more\"", "section": "alphabet", "forms": ["Ω", "ω"]}'::jsonb, NULL),
  ('fa', 'آ ا', '{"name": "الف", "roman_name": "Alef", "transliteration": "â", "ipa": "ɒː", "sound_hint": "a in \"father\"", "note": "آ (with the madda) is used at the start of a word, ا everywhere else. At the start of a word a bare ا only carries a short vowel (اَ اِ اُ).", "section": "alphabet", "forms": ["ا", "آ", "ـا", "ـا"]}'::jsonb, NULL),
  ('fa', 'ب', '{"name": "بِ", "roman_name": "Be", "transliteration": "b", "ipa": "b", "sound_hint": "b in \"book\"", "section": "alphabet", "forms": ["ب", "بـ", "ـبـ", "ـب"]}'::jsonb, NULL),
  ('fa', 'پ', '{"name": "پِ", "roman_name": "Pe", "transliteration": "p", "ipa": "p", "sound_hint": "p in \"pen\"", "section": "alphabet", "forms": ["پ", "پـ", "ـپـ", "ـپ"]}'::jsonb, NULL),
  ('fa', 'ت', '{"name": "تِ", "roman_name": "Te", "transliteration": "t", "ipa": "t", "sound_hint": "t in \"ten\"", "section": "alphabet", "forms": ["ت", "تـ", "ـتـ", "ـت"]}'::jsonb, NULL),
  ('fa', 'ث', '{"name": "ثِ", "roman_name": "Se", "transliteration": "s", "ipa": "s", "sound_hint": "s in \"sad\"", "note": "Found mostly in words borrowed from Arabic.", "section": "alphabet", "forms": ["ث", "ثـ", "ـثـ", "ـث"]}'::jsonb, NULL),
  ('fa', 'ج', '{"name": "جیم", "roman_name": "Jim", "transliteration": "j", "ipa": "d͡ʒ", "sound_hint": "j in \"job\"", "section": "alphabet", "forms": ["ج", "جـ", "ـجـ", "ـج"]}'::jsonb, NULL),
  ('fa', 'چ', '{"name": "چِ", "roman_name": "Che", "transliteration": "ch", "ipa": "t͡ʃ", "sound_hint": "ch in \"cheese\"", "section": "alphabet", "forms": ["چ", "چـ", "ـچـ", "ـچ"]}'::jsonb, NULL),
  ('fa', 'ح', '{"name": "حِ", "roman_name": "He (jimi)", "transliteration": "h", "ipa": "h", "sound_hint": "h in \"hit\"", "note": "Found mostly in words borrowed from Arabic.", "section": "alphabet", "forms": ["ح", "حـ", "ـحـ", "ـح"]}'::jsonb, NULL),
  ('fa', 'خ', '{"name": "خِ", "roman_name": "Khe", "transliteration": "kh", "ipa": "x", "sound_hint": "ch in Scottish \"loch\"", "section": "alphabet", "forms": ["خ", "خـ", "ـخـ", "ـخ"]}'::jsonb, NULL),
  ('fa', 'د', '{"name": "دال", "roman_name": "Dal", "transliteration": "d", "ipa": "d", "sound_hint": "d in \"do\"", "section": "alphabet", "forms": ["د", "د", "ـد", "ـد"]}'::jsonb, NULL),
  ('fa', 'ذ', '{"name": "ذال", "roman_name": "Zal", "transliteration": "z", "ipa": "z", "sound_hint": "z in \"zoo\"", "note": "Found mostly in words borrowed from Arabic.", "section": "alphabet", "forms": ["ذ", "ذ", "ـذ", "ـذ"]}'::jsonb, NULL),
  ('fa', 'ر', '{"name": "رِ", "roman_name": "Re", "transliteration": "r", "ipa": "ɾ", "sound_hint": "tapped r, as in Spanish \"pero\"", "section": "alphabet", "forms": ["ر", "ر", "ـر", "ـر"]}'::jsonb, NULL),
  ('fa', 'ز', '{"name": "زِ", "roman_name": "Ze", "transliteration": "z", "ipa": "z", "sound_hint": "z in \"zoo\"", "section": "alphabet", "forms": ["ز", "ز", "ـز", "ـز"]}'::jsonb, NULL),
  ('fa', 'ژ', '{"name": "ژِ", "roman_name": "Zhe", "transliteration": "zh", "ipa": "ʒ", "sound_hint": "s in \"measure\"", "section": "alphabet", "forms": ["ژ", "ژ", "ـژ", "ـژ"]}'::jsonb, NULL),
  ('fa', 'س', '{"name": "سین", "roman_name": "Sin", "transliteration": "s", "ipa": "s", "sound_hint": "s in \"sad\"", "section": "alphabet", "forms": ["س", "سـ", "ـسـ", "ـس"]}'::jsonb, NULL),
  ('fa', 'ش', '{"name": "شین", "roman_name": "Shin", "transliteration": "sh", "ipa": "ʃ", "sound_hint": "sh in \"she\"", "section": "alphabet", "forms": ["ش", "شـ", "ـشـ", "ـش"]}'::jsonb, NULL),
  ('fa', 'ص', '{"name": "صاد", "roman_name": "Sad", "transliteration": "s", "ipa": "s", "sound_hint": "s in \"sad\"", "note": "Found mostly in words borrowed from Arabic.", "section": "alphabet", "forms": ["ص", "صـ", "ـصـ", "ـص"]}'::jsonb, NULL),
  ('fa', 'ض', '{"name": "ضاد", "roman_name": "Zad", "transliteration": "z", "ipa": "z", "sound_hint": "z in \"zoo\"", "note": "Found mostly in words borrowed from Arabic.", "section": "alphabet", "forms": ["ض", "ضـ", "ـضـ", "ـض"]}'::jsonb, NULL),
  ('fa', 'ط', '{"name": "طا", "roman_name": "Ta", "transliteration": "t", "ipa": "t", "sound_hint": "t in \"ten\"", "note": "Found mostly in words borrowed from Arabic.", "section": "alphabet", "forms": ["ط", "طـ", "ـطـ", "ـط"]}'::jsonb, NULL),
  ('fa', 'ظ', '{"name": "ظا", "roman_name": "Za", "transliteration": "z", "ipa": "z", "sound_hint": "z in \"zoo\"", "note": "Found mostly in words borrowed from Arabic.", "section": "alphabet", "forms": ["ظ", "ظـ", "ـظـ", "ـظ"]}'::jsonb, NULL),
  ('fa', 'ع', '{"name": "عِین", "roman_name": "Eyn", "transliteration": "''", "ipa": "ʔ", "sound_hint": "the catch in \"uh-oh\"", "note": "Often silent between vowels, where it just lengthens the vowel.", "section": "alphabet", "forms": ["ع", "عـ", "ـعـ", "ـع"]}'::jsonb, NULL),
  ('fa', 'غ', '{"name": "غِین", "roman_name": "Gheyn", "transliteration": "gh", "ipa": "ɢ", "sound_hint": "like a French r", "section": "alphabet", "forms": ["غ", "غـ", "ـغـ", "ـغ"]}'::jsonb, NULL),
  ('fa', 'ف', '{"name": "فِ", "roman_name": "Fe", "transliteration": "f", "ipa": "f", "sound_hint": "f in \"food\"", "section": "alphabet", "forms": ["ف", "فـ", "ـفـ", "ـف"]}'::jsonb, NULL),
  ('fa', 'ق', '{"name": "قاف", "roman_name": "Ghaf", "transliteration": "gh", "ipa": "ɢ", "sound_hint": "like a French r", "note": "In Farsi it sounds the same as غ.", "section": "alphabet", "forms": ["ق", "قـ", "ـقـ", "ـق"]}'::jsonb, NULL),
  ('fa', 'ک', '{"name": "کاف", "roman_name": "Kaf", "transliteration": "k", "ipa": "k", "sound_hint": "k in \"kite\"", "section": "alphabet", "forms": ["ک", "کـ", "ـکـ", "ـک"]}'::jsonb, NULL),
  ('fa', 'گ', '{"name": "گاف", "roman_name": "Gaf", "transliteration": "g", "ipa": "ɡ", "sound_hint": "g in \"get\"", "section": "alphabet", "forms": ["گ", "گـ", "ـگـ", "ـگ"]}'::jsonb, NULL),
  ('fa', 'ل', '{"name": "لام", "roman_name": "Lam", "transliteration": "l", "ipa": "l", "sound_hint": "l in \"let\"", "section": "alphabet", "forms": ["ل", "لـ", "ـلـ", "ـل"]}'::jsonb, NULL),
  ('fa', 'م', '{"name": "میم", "roman_name": "Mim", "transliteration": "m", "ipa": "m", "sound_hint": "m in \"milk\"", "section": "alphabet", "forms": ["م", "مـ", "ـمـ", "ـم"]}'::jsonb, NULL),
  ('fa', 'ن', '{"name": "نون", "roman_name": "Nun", "transliteration": "n", "ipa": "n", "sound_hint": "n in \"nice\"", "section": "alphabet", "forms": ["ن", "نـ", "ـنـ", "ـن"]}'::jsonb, NULL),
  ('fa', 'و', '{"name": "واو", "roman_name": "Vav", "transliteration": "v", "ipa": "v", "sound_hint": "v in \"very\"", "note": "Also spells the vowels \"u\" and \"o\" (see او و).", "section": "alphabet", "forms": ["و", "و", "ـو", "ـو"]}'::jsonb, NULL),
  ('fa', 'ه', '{"name": "هِ", "roman_name": "He (do-cheshm)", "transliteration": "h", "ipa": "h", "sound_hint": "h in \"hit\"", "note": "At the end of a word it is often silent and marks a final \"e\" sound (خانه).", "section": "alphabet", "forms": ["ه", "هـ", "ـهـ", "ـه"]}'::jsonb, NULL),
  ('fa', 'ی', '{"name": "یِ", "roman_name": "Ye", "transliteration": "y", "ipa": "j", "sound_hint": "y in \"yes\"", "note": "Also spells the vowel \"i\" (see ای ی).", "section": "alphabet", "forms": ["ی", "یـ", "ـیـ", "ـی"]}'::jsonb, NULL),
  ('fa', 'ء', '{"name": "هَمزه", "roman_name": "Hamze", "transliteration": "''", "ipa": "ʔ", "sound_hint": "the catch in \"uh-oh\"", "note": "Also written on a seat: أ ؤ ئ (رئیس, مؤمن).", "section": "extra"}'::jsonb, NULL),
  ('fa', 'اَ َ', '{"name": "زِبَر", "roman_name": "Zebar (fathe)", "transliteration": "a", "ipa": "æ", "sound_hint": "a in \"cat\"", "note": "Usually not written. Placed above the letter it follows.", "section": "vowel_signs"}'::jsonb, NULL),
  ('fa', 'اِ ِ', '{"name": "زیر", "roman_name": "Zir (kasre)", "transliteration": "e", "ipa": "e", "sound_hint": "e in \"get\"", "note": "Usually not written. Placed below the letter it follows.", "section": "vowel_signs"}'::jsonb, NULL),
  ('fa', 'اُ ُ', '{"name": "پیش", "roman_name": "Pish (zamme)", "transliteration": "o", "ipa": "o", "sound_hint": "o in \"more\"", "note": "Usually not written. Placed above the letter it follows.", "section": "vowel_signs"}'::jsonb, NULL),
  ('fa', 'او و', '{"name": "او", "roman_name": "U", "transliteration": "u", "ipa": "uː", "sound_hint": "oo in \"food\"", "note": "Written او at the start of a word, و elsewhere.", "section": "vowel_signs", "forms": ["و", "او", "ـو", "ـو"]}'::jsonb, NULL),
  ('fa', 'ـّ', '{"name": "تَشدید", "roman_name": "Tashdid", "sound_hint": "say the letter twice as long, like \"kk\" in \"bookkeeper\"", "note": "Doubles the consonant it sits on: بَچّه (bachche), اوّل (avval). Usually not written.", "section": "extra"}'::jsonb, 'https://media.glosy.gr/noamuz/images/letters/tashdid.png'),
  ('fa', 'ای ی', '{"name": "ای", "roman_name": "I", "transliteration": "i", "ipa": "iː", "sound_hint": "ee in \"see\"", "note": "Written ای at the start of a word, ی elsewhere.", "section": "vowel_signs", "forms": ["ی", "ایـ", "ـیـ", "ـی"]}'::jsonb, NULL)
) AS v(language_code, letter_sign, metadata, image_url)
JOIN languages lang ON lang.code = v.language_code
WHERE l.language_id = lang.id
  AND l.letter_sign = v.letter_sign;

COMMIT;
