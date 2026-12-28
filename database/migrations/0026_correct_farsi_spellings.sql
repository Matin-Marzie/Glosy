-- Corrects the spelling of 36 Farsi words, and removes 17 that were in the
-- dictionary more than once, mostly under two spellings.
--
-- A renamed word keeps its id, so its translations and its place in the
-- vocabulary of users stay as they are.
--
-- Before a duplicate is removed, whatever only it had moves to the word that
-- stays: "toy" was linked to اَسباب بازی but not to اَسباب‌بازی, and would have lost
-- its Farsi translation. بار (دَفعه) and بار (وَزن) become one word, بار, with the
-- translations of both meanings. A user who saved only the duplicate gets the word that
-- stays, with the same review progress.
--
-- Words are matched on id and written form, so running it again changes nothing.
-- If a reel's subtitles use a duplicate, the database refuses and nothing changes.

BEGIN;

-- 1. Spelling
CREATE TEMP TABLE spellings (id bigint, old_form text, new_form text) ON COMMIT DROP;

INSERT INTO spellings (id, old_form, new_form) VALUES
    (200092, 'تُخم‌مُرغ', 'تُخمِ‌مُرغ'),
    (200095, 'تی', 'تِی'),
    (200101, 'ثَبت‌نام', 'ثَبتِ‌نام'),
    (200124, 'خواننده', 'خوانَنده'),
    (200134, 'خُداحافظ', 'خُداحافِظ'),
    (200192, 'ساندویچ', 'ساندِویچ'),
    (200201, 'سَفید', 'سِفید'),
    (200219, 'شُنیدَن', 'شِنیدَن'),
    (200259, 'فُندُق', 'فَندُق'),
    (200274, 'قِطار', 'قَطار'),
    (200283, 'لیمو', 'لِیمو'),
    (200305, 'نوشتَن', 'نِوِشتَن'),
    (200307, 'نیمکت', 'نیمکَت'),
    (200310, 'هواپیما', 'هَواپِیما'),
    (200311, 'هویج', 'هَویج'),
    (200312, 'هَندوانه', 'هَندِوانه'),
    (200331, 'پَنجِره', 'پَنجَره'),
    (200355, 'ژاکِت', 'ژاکَت'),
    (200366, 'کَبوتر', 'کَبوتَر'),
    (200382, 'کیلوگَرَم', 'کیلوگِرَم'),
    (200401, 'آب‌وَهَوا', 'آب‌وهَوا'),
    (200403, 'آخَرِ هَفتِه', 'آخَر‌هَفته'),
    (200414, 'آفرین!', 'آفَّرین'),
    (200422, 'آهان!', 'آهان'),
    (200424, 'آهِستِه', 'آهِسته'),
    (200428, 'اعداد', 'اَعداد'),
    (200430, 'اَحوال‌پُرسی', 'احوال‌پُرسی'),
    (200437, 'اَطرافِ', 'اَطراف'),
    (200441, 'اَلبَتِّه', 'اَلبَتّه'),
    (200445, 'اَوَّل', 'اوَّل'),
    (200446, 'اَپلیکِیشَن', 'اَپلیکِیشِن'),
    (200450, 'اُجاق گاز', 'اُجاق‌گاز'),
    (200458, 'اِستِفادِه', 'اِستِفاده'),
    (200459, 'اِستِفادِه شُدَن', 'اِستِفاده شُدَن'),
    (200478, 'اینها', 'این‌ها'),
    (200479, 'با هَم', 'باهَم');

UPDATE public.words w
SET written_form = s.new_form
FROM spellings s
WHERE w.id = s.id
  AND w.written_form = s.old_form;

-- 2. Duplicates: the word to remove, and the one that stays
CREATE TEMP TABLE duplicates (id bigint, written_form text, kept_id bigint, kept_form text) ON COMMIT DROP;

INSERT INTO duplicates (id, written_form, kept_id, kept_form) VALUES
    (200410, 'آشپَزخانِه', 200409, 'آشپَزخانه'),
    (200435, 'اَسباب بازی', 200436, 'اَسباب‌بازی'),
    (200438, 'اَعداد', 200428, 'اَعداد'),
    (200444, 'اَنجام‌دادَن', 200443, 'اَنجام دادَن'),
    (200453, 'اِتاق', 200030, 'اُتاق'),
    (200464, 'اِشکالی نَداره', 200463, 'اِشکال نَداره!'),
    (200473, 'ایمیل', 200472, 'ایمِیل'),
    (200584, 'تُخمِ‌مُرغ', 200092, 'تُخمِ‌مُرغ'),
    (200636, 'خُداحافِظ', 200134, 'خُداحافِظ'),
    (200751, 'شِنیدَن', 200219, 'شِنیدَن'),
    (200939, 'هَواپِیما', 200310, 'هَواپِیما'),
    (200940, 'هَواپیما', 200310, 'هَواپِیما'),
    (200941, 'هَویج', 200311, 'هَویج'),
    (200454, 'اِدارِه', 200037, 'اِداره'),
    (201125, 'اداره', 200037, 'اِداره'),
    -- One word with both meanings: time (دَفعه) and load (حَمل و نَقل)
    (200482, 'بار (دَفعه)', 200481, 'بار'),
    (209590, 'بار (وَزن)', 200481, 'بار');

DELETE FROM duplicates d
WHERE NOT EXISTS (SELECT 1 FROM public.words w WHERE w.id = d.id AND w.written_form = d.written_form)
   OR NOT EXISTS (SELECT 1 FROM public.words w WHERE w.id = d.kept_id AND w.written_form = d.kept_form);

-- Translations of the duplicate
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT d.kept_id, t.translation_word_id, t.level
FROM duplicates d
JOIN public.word_translations t ON t.word_id = d.id
WHERE t.translation_word_id IS NOT NULL
ON CONFLICT (word_id, translation_word_id) DO NOTHING;

-- Words the duplicate is a translation of
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT t.word_id, d.kept_id, kept.level
FROM duplicates d
JOIN public.word_translations t ON t.translation_word_id = d.id
JOIN public.words kept ON kept.id = d.kept_id
ON CONFLICT (word_id, translation_word_id) DO NOTHING;

-- Users who saved only the duplicate
-- (of two duplicates of one word, the one they know best)
UPDATE public.user_vocabulary u
SET word_id = best.kept_id
FROM (
    SELECT DISTINCT ON (v.user_id, v.user_languages_id, d.kept_id) v.id, d.kept_id
    FROM public.user_vocabulary v
    JOIN duplicates d ON d.id = v.word_id
    WHERE NOT EXISTS (
        SELECT 1
        FROM public.user_vocabulary k
        WHERE k.user_id = v.user_id
          AND k.user_languages_id = v.user_languages_id
          AND k.word_id = d.kept_id
    )
    ORDER BY v.user_id, v.user_languages_id, d.kept_id, v.stability DESC NULLS LAST, v.id
) best
WHERE u.id = best.id;

DELETE FROM public.words w
USING duplicates d
WHERE w.id = d.id;

COMMIT;
