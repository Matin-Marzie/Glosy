-- Adds Russian as a native language, for learning Greek: the language itself, and
-- the Greek letters explained in Russian (letters.metadata.native.ru, see 0019).
--
-- Russian has no words of its own. The Greek words get their Russian translations
-- as plain text (see 0024), from database/translations/greek/russian.sql: run that
-- file after this one.
--
-- The app has the ids of the languages built in, and Russian is 4 there. If 4 is
-- already another language, or Russian has another id, this stops with an error
-- and changes nothing.
--
-- Run this before releasing the app version that offers Russian. Running it again
-- changes nothing.

BEGIN;

INSERT INTO public.languages (id, name, code)
SELECT 4, 'Russian', 'ru'
WHERE NOT EXISTS (SELECT 1 FROM public.languages WHERE id = 4 AND code = 'ru');

SELECT setval('public.languages_id_seq', GREATEST((SELECT last_value FROM public.languages_id_seq), 4));

UPDATE public.letters l
SET metadata = jsonb_set(l.metadata, '{native,ru}', v.explanation)
FROM (VALUES
  ('α', '{"name": "Альфа", "transliteration": "а", "sound_hint": "как «а» в слове «мама»"}'::jsonb),
  ('β', '{"name": "Вита", "transliteration": "в", "sound_hint": "как «в» в слове «вода»"}'::jsonb),
  ('γ', '{"name": "Гамма", "transliteration": "г / й", "sound_hint": "мягкое протяжное «г», как в украинском или в слове «ага»; перед ε и ι — как «й» в слове «йод»"}'::jsonb),
  ('δ', '{"name": "Дельта", "transliteration": "д (межзубное)", "sound_hint": "как th в английском слове «this»: кончик языка между зубами, с голосом"}'::jsonb),
  ('ε', '{"name": "Эпсилон", "transliteration": "э", "sound_hint": "как «э» в слове «это»"}'::jsonb),
  ('ζ', '{"name": "Зита", "transliteration": "з", "sound_hint": "как «з» в слове «зал»"}'::jsonb),
  ('η', '{"name": "Ита", "transliteration": "и", "sound_hint": "как «и» в слове «мир»"}'::jsonb),
  ('θ', '{"name": "Фита", "transliteration": "с (межзубное)", "sound_hint": "как th в английском слове «think»: кончик языка между зубами, без голоса"}'::jsonb),
  ('ι', '{"name": "Йота", "transliteration": "и", "sound_hint": "как «и» в слове «мир»"}'::jsonb),
  ('κ', '{"name": "Каппа", "transliteration": "к", "sound_hint": "как «к» в слове «кот»"}'::jsonb),
  ('λ', '{"name": "Лямбда", "transliteration": "л", "sound_hint": "среднее между «л» и «ль»; перед ι — как «ль» в слове «лист»"}'::jsonb),
  ('μ', '{"name": "Ми", "transliteration": "м", "sound_hint": "как «м» в слове «мама»"}'::jsonb),
  ('ν', '{"name": "Ни", "transliteration": "н", "sound_hint": "как «н» в слове «нос»"}'::jsonb),
  ('ξ', '{"name": "Кси", "transliteration": "кс", "sound_hint": "как «кс» в слове «такси»"}'::jsonb),
  ('ο', '{"name": "Омикрон", "transliteration": "о", "sound_hint": "как ударное «о» в слове «дом»", "note": "Всегда читается как «о», даже без ударения."}'::jsonb),
  ('π', '{"name": "Пи", "transliteration": "п", "sound_hint": "как «п» в слове «папа»"}'::jsonb),
  ('ρ', '{"name": "Ро", "transliteration": "р", "sound_hint": "как «р» в слове «рука»"}'::jsonb),
  ('σ ς', '{"name": "Сигма", "transliteration": "с", "sound_hint": "как «с» в слове «сад»", "note": "ς пишется только в конце слова, σ — во всех остальных местах."}'::jsonb),
  ('τ', '{"name": "Тау", "transliteration": "т", "sound_hint": "как «т» в слове «там»"}'::jsonb),
  ('υ', '{"name": "Ипсилон", "transliteration": "и", "sound_hint": "как «и» в слове «мир»"}'::jsonb),
  ('φ', '{"name": "Фи", "transliteration": "ф", "sound_hint": "как «ф» в слове «фото»"}'::jsonb),
  ('χ', '{"name": "Хи", "transliteration": "х", "sound_hint": "как «х» в слове «хлеб»; перед ε и ι — мягко, как в слове «хитрый»"}'::jsonb),
  ('ψ', '{"name": "Пси", "transliteration": "пс", "sound_hint": "как «пс» в слове «псих»"}'::jsonb),
  ('ω', '{"name": "Омега", "transliteration": "о", "sound_hint": "как ударное «о» в слове «дом»", "note": "Всегда читается как «о», даже без ударения."}'::jsonb)
) AS v (letter_sign, explanation)
WHERE l.language_id = 2
  AND l.letter_sign = v.letter_sign;

COMMIT;
