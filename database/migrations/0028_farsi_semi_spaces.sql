-- Semi-spaces: 112 Farsi spellings. A compound is one word, so its parts are joined
-- by a semi-space (U+200C) and not a space: نیمه‌شَب, هَمه‌چیز, اَسب‌سَواری, به‌سُرعَت, and
-- کَسب‌وکار like آب‌وهَوا.
--
-- The space stays in verbs (اَنجام دادَن), in names of places, and between words that
-- are separate words (کیفِ پول, خانه روستایی, با اِحتیاط).
--
-- Records that held two words with "," or "/" between them now hold one: هَمراه، هَمراه با
-- is هَمراه با, and مَعنا/مَعنی joins مَعنی. Two are split in two: summer and winter
-- solstice, and εσύ and εσείς. In Greek the other commas stay: they show two spellings
-- of a word (αγαπώ, αγαπάω) or its genders (μικρός,-ή,-ό).
--
-- Duplicates are merged the same way as in 0027. "Afternoon" was one of them, once
-- misspelled as بَعد اَظُهر.
--
-- Words are matched on id and written form, so running it again changes nothing.
-- Run it after 0027.

BEGIN;

-- 1. Spelling
CREATE TEMP TABLE spellings (id bigint PRIMARY KEY, old_form text, new_form text) ON COMMIT DROP;

INSERT INTO spellings (id, old_form, new_form) VALUES
    (105048, 'βροντά, βροντάει', 'βροντάω, βροντώ'),
    (105646, 'εσύ,εσείς', 'εσύ'),
    (105937, 'κατουραώ, κατουρώ', 'κατουράω, κατουρώ'),
    (106360, 'ξάδελφος/ξαδέλφη, ξάφερφος/ξαδέρφη', 'ξάδελφος/ξαδέλφη, ξάδερφος/ξαδέρφη'),
    (200173, 'رَعد و بَرق', 'رَعد‌وبَرق'),
    (200492, 'به خِیر', 'به‌خِیر'),
    (200494, 'به سَمت', 'به‌سَمت'),
    (200507, 'بَرف بازی', 'بَرف‌بازی'),
    (200516, 'بَعد اَظُهر', 'بَعد‌اَز‌ظُهر'),
    (200521, 'بَعضی وَقتها', 'بَعضی‌وَقت‌ها'),
    (200668, 'دُوچَرخه سَواری', 'دُوچَرخه‌سَواری'),
    (200669, 'دُوچَرخه سَواری کَردَن', 'دُوچَرخه‌سَواری کَردَن'),
    (200741, 'شُروع شُدَن/کَردَن', 'شُروع شُدَن'),
    (200796, 'قُرمه سَبزی', 'قُرمه‌سَبزی'),
    (200915, 'نیمه شَب', 'نیمه‌شَب'),
    (200924, 'هَمراه، هَمراه با', 'هَمراه با'),
    (200929, 'هَمه جا', 'هَمه‌جا'),
    (200930, 'هَمه چیز', 'هَمه‌چیز'),
    (200933, 'هَمین طور', 'هَمین‌طور'),
    (200946, 'هیچ کَس', 'هیچ‌کَس'),
    (200968, 'وَقتی کِه', 'وَقتی‌کِه'),
    (201086, 'یِک/یَکی', 'یِک'),
    (201115, 'آنتی ویروس', 'آنتی‌ویروس'),
    (201141, 'اَسب سَواری', 'اَسب‌سَواری'),
    (201206, 'با این حال', 'با‌این‌حال'),
    (201218, 'باعِث ... بودَن/شُدَن', 'باعِث شُدَن'),
    (201223, 'بانجی جامپینگ', 'بانجی‌جامپینگ'),
    (201224, 'به دُرُستی', 'به‌دُرُستی'),
    (201225, 'به نُدرَت', 'به‌نُدرَت'),
    (201229, 'بَد اَخلاق', 'بَد‌اَخلاق'),
    (201230, 'بَدَن دَرد', 'بَدَن‌دَرد'),
    (201257, 'بِه تَنهایی', 'بِه‌تَنهایی'),
    (201258, 'بِه جا', 'بِه‌جا'),
    (201259, 'بِه خاطِر', 'بِه‌خاطِر'),
    (201261, 'بِه خوبی', 'بِه‌خوبی'),
    (201263, 'بِه سُرعَت', 'بِه‌سُرعَت'),
    (201264, 'بِه هَر حال', 'بِه‌هَر‌حال'),
    (201265, 'بِه هَمین خاطِر', 'بِه‌هَمین‌خاطِر'),
    (201279, 'تا بِه حال', 'تا‌بِه‌حال'),
    (201335, 'تُند تُند', 'تُند‌تُند'),
    (201392, 'خانه تَکانی', 'خانه‌تَکانی'),
    (201492, 'زَمانی کِه', 'زَمانی‌کِه'),
    (201498, 'زِیتون پَروَرده', 'زِیتون‌پَروَرده'),
    (201562, 'صَفحه نَمایِش', 'صَفحه‌نَمایِش'),
    (201563, 'صَفحه کِلید', 'صَفحه‌کِلید'),
    (201584, 'عَلاقه مَندی', 'عَلاقه‌مَندی'),
    (201585, 'عَلاوه بَر', 'عَلاوه‌بَر'),
    (201586, 'عَلاوه بَر این', 'عَلاوه‌بَر‌این'),
    (201601, 'فَرهَنگ لُغَت', 'فَرهَنگ‌لُغَت'),
    (201738, 'مُنتَظِر ماندَن/بودَن', 'مُنتَظِر ماندَن'),
    (201788, 'نُقطه چین', 'نُقطه‌چین'),
    (201820, 'هَنگامی کِه', 'هَنگامی‌کِه'),
    (201828, 'واژه سازی', 'واژه‌سازی'),
    (201862, 'پیاده رَوی', 'پیاده‌رَوی'),
    (201893, 'کَسب و کار', 'کَسب‌وکار'),
    (201896, 'کَم و بیش', 'کَم‌وبیش'),
    (201931, 'یَک‌بار مَصرَف', 'یَک‌بار‌مَصرَف'),
    (201984, 'اَرائه دادَن/کَردَن', 'اِرائه دادَن'),
    (202062, 'بِه تازِگی', 'بِه‌تازِگی'),
    (202064, 'بِه روزرَسانی', 'بِه‌روزرَسانی'),
    (202066, 'بِه طورِ کُلّی', 'بِه‌طورِ کُلّی'),
    (202067, 'بِه ویژه', 'بِه‌ویژه'),
    (202069, 'بِه کُلّی', 'بِه‌کُلّی'),
    (202159, 'جَشنواره‌ سینَمایی', 'جَشنواره سینَمایی'),
    (202185, 'حَمل و نَقل', 'حَمل‌ونَقل'),
    (202222, 'دو بَرابَر', 'دو‌بَرابَر'),
    (202233, 'دَر حالی کِه', 'دَر حالی‌کِه'),
    (202236, 'دَر صورَتی که', 'دَر صورَتی‌که'),
    (202273, 'راه اَندازی', 'راه‌اَندازی'),
    (202292, 'رَسانه ای', 'رَسانه‌ای'),
    (202362, 'شِبهِ قاره', 'شِبه‌قاره'),
    (202367, 'شیشه گَر', 'شیشه‌گَر'),
    (202413, 'فارِغُ التَّحصیل', 'فارِغُ‌التَّحصیل'),
    (202414, 'فارِغُ التَّحصیلی', 'فارِغُ‌التَّحصیلی'),
    (202641, 'پُر اِنِرژی', 'پُر‌اِنِرژی'),
    (202643, 'پُر خَطَر', 'پُر‌خَطَر'),
    (202644, 'پُرسِش واژه', 'پُرسِش‌واژه'),
    (202704, 'گَرد و خاک', 'گَرد‌وخاک'),
    (202749, 'اعتماد به نَفس', 'اعتماد‌به‌نَفس'),
    (202767, 'اِستِرِس زا', 'اِستِرِس‌زا'),
    (202784, 'بَخیه‌زَدَن/کَردَن', 'بَخیه زَدَن'),
    (202809, 'تازه کَشف‌شُده', 'تازه‌کَشف‌شُده'),
    (202833, 'تَقسیم نَشُدَنی', 'تَقسیم‌نَشُدَنی'),
    (202964, 'شَر و شور', 'شَر‌وشور'),
    (203144, 'پُر دَرآمَد', 'پُر‌دَرآمَد'),
    (203420, 'راجِع بِه', 'راجِع‌بِه'),
    (203434, 'بِه نَظَر', 'بِه‌نَظَر'),
    (204169, 'مُنحَصِر بِه فَرد', 'مُنحَصِر‌بِه‌فَرد'),
    (205830, 'عَصر بِخِیر', 'عَصر‌بِخِیر'),
    (208830, 'هَر چیزی', 'هَر‌چیزی'),
    (208927, 'دو بَرابَر کَردَن', 'دو‌بَرابَر کَردَن'),
    (208971, 'پُرسَر و صِدا', 'پُرسَر‌وصِدا'),
    (209034, 'یِک جایی', 'یِک‌جایی'),
    (209071, 'آزار دِهَنده', 'آزار‌دِهَنده'),
    (209077, 'بِه عَقَب', 'بِه‌عَقَب'),
    (209099, 'پوشیده شُده', 'پوشیده‌شُده'),
    (209103, 'لِباس پوشیده', 'لِباس‌پوشیده'),
    (209285, 'با اِستِعداد', 'با‌اِستِعداد'),
    (209306, 'هَر چه', 'هَر‌چه'),
    (209450, 'بِه سَمتِ پایین', 'بِه‌سَمتِ پایین'),
    (209624, 'بِه بَعد', 'بِه‌بَعد'),
    (209727, 'یِک زَمانی', 'یِک‌زَمانی'),
    (209790, 'بِه سَمتِ بالا', 'بِه‌سَمتِ بالا'),
    (210127, 'اَز این‌رو', 'اَز‌این‌رو'),
    (210461, 'جَزر و مَد', 'جَزر‌ومَد'),
    (211893, 'اِنقِلابِ‌تابِستانی/زِمِستانی', 'اِنقِلابِ‌تابِستانی'),
    (212944, 'فیلد مارشال', 'فیلد‌مارشال'),
    (212986, 'تا زَمانی که', 'تا زَمانی‌که'),
    (212991, 'هَر قَدَر', 'هَر‌قَدَر'),
    (212997, 'به نَفع', 'به‌نَفع'),
    (213064, 'به سَمتِ شُمال', 'به‌سَمتِ شُمال'),
    (213112, 'به زیبایی', 'به‌زیبایی'),
    (213125, 'به لِحاظِ مادّی', 'به‌لِحاظِ مادّی'),
    (213220, 'به سَمتِ جُنوب', 'به‌سَمتِ جُنوب'),
    (213225, 'به اِتِّفاقِ آرا', 'به‌اِتِّفاقِ آرا'),
    (213324, 'به سَمتِ غَرب', 'به‌سَمتِ غَرب'),
    (213393, 'دَست بازی', 'دَست‌بازی'),
    (213413, 'تاج گُل', 'تاج‌گُل'),
    (213450, 'بی‌سَر و صِدا', 'بی‌سَر‌وصِدا'),
    (213491, 'به سَمتِ شَرق', 'به‌سَمتِ شَرق'),
    (213562, 'پُمپ بِنزین', 'پُمپ‌بِنزین'),
    (213570, 'به سَمتِ شُمالِ‌شَرقی', 'به‌سَمتِ شُمالِ‌شَرقی'),
    (213772, 'شَب بِخِیر', 'شَب‌بِخِیر'),
    (213924, 'تا جایی که', 'تا جایی‌که');

UPDATE public.words w
SET written_form = s.new_form
FROM spellings s
WHERE w.id = s.id
  AND w.written_form = s.old_form;

-- 2. Duplicates: the word to remove, and the one that stays
CREATE TEMP TABLE duplicates (id bigint PRIMARY KEY, written_form text, kept_id bigint, kept_form text) ON COMMIT DROP;

INSERT INTO duplicates (id, written_form, kept_id, kept_form) VALUES
    (204217, 'بَعدِازظُهر', 200516, 'بَعد‌اَز‌ظُهر'),
    (202022, 'باعِث شُدَن', 201218, 'باعِث شُدَن'),
    (201681, 'مَعنا/مَعنی', 200825, 'مَعنی'),
    (202546, 'مُنتَظِرماندَن', 201738, 'مُنتَظِر ماندَن'),
    (209751, 'اَرائه دادَن', 201984, 'اِرائه دادَن'),
    (202612, 'هِنگام/دَرهِنگام', 201819, 'هَنگام'),
    (120089, 'αυτός/αυτή', 100122, 'αυτός,-ή,-ό,-οί,-ές,-ά'),
    (104089, 'κτυπάω, κτυπώ', 101803, 'χτυπάω, χτυπώ');

DELETE FROM duplicates d
WHERE NOT EXISTS (SELECT 1 FROM public.words w WHERE w.id = d.id AND w.written_form = d.written_form)
   OR NOT EXISTS (SELECT 1 FROM public.words w WHERE w.id = d.kept_id AND w.written_form = d.kept_form);

-- Links to other words, in both directions. Both ends can be a duplicate.
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT DISTINCT a.id, b.id, b.level
FROM public.word_translations t
LEFT JOIN duplicates da ON da.id = t.word_id
LEFT JOIN duplicates db ON db.id = t.translation_word_id
JOIN public.words a ON a.id = COALESCE(da.kept_id, t.word_id)
JOIN public.words b ON b.id = COALESCE(db.kept_id, t.translation_word_id)
WHERE (da.id IS NOT NULL OR db.id IS NOT NULL)
  AND a.id <> b.id
ON CONFLICT DO NOTHING;

-- Translations that are plain text
INSERT INTO public.word_translations (word_id, text, text_language_id, level)
SELECT DISTINCT ON (d.kept_id, t.text_language_id, t.text) d.kept_id, t.text, t.text_language_id, t.level
FROM public.word_translations t
JOIN duplicates d ON d.id = t.word_id
WHERE t.text IS NOT NULL
ON CONFLICT DO NOTHING;

-- Reel subtitles
UPDATE public.sentence_tokens s
SET word_id = d.kept_id
FROM duplicates d
WHERE s.word_id = d.id;

-- Users who saved only duplicates (of several, the one they know best)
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

-- 3. The second word of the two that are split
INSERT INTO public.words (id, written_form, part_of_speech, language_id, level)
SELECT (SELECT max(id) + 1 FROM public.words WHERE language_id = old.language_id),
    v.new_form, old.part_of_speech, old.language_id, old.level
FROM (VALUES
    (211893, 'اِنقِلابِ‌تابِستانی', 'اِنقِلابِ‌زِمِستانی'),
    (105646, 'εσύ', 'εσείς')
) AS v (old_id, old_form, new_form)
JOIN public.words old ON old.id = v.old_id AND old.written_form = v.old_form
WHERE NOT EXISTS (
    SELECT 1 FROM public.words w WHERE w.language_id = old.language_id AND w.written_form = v.new_form
);

-- εσύ is تو, εσείς is شُما
DELETE FROM public.word_translations
WHERE (word_id = 105646 AND translation_word_id = 203277)
   OR (word_id = 203277 AND translation_word_id = 105646);

WITH pairs (a, b) AS (
    SELECT w.id, v.other_id
    FROM (VALUES
        ('εσείς', 2, 770),
        ('εσείς', 2, 203277),
        ('شُما', 3, 770),
        ('اِنقِلابِ‌زِمِستانی', 3, 6758),
        ('اِنقِلابِ‌زِمِستانی', 3, 124925)
    ) AS v (written_form, language_id, other_id)
    JOIN public.words w ON w.written_form = v.written_form AND w.language_id = v.language_id
    JOIN public.words other ON other.id = v.other_id
)
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT p.a, p.b, w.level FROM pairs p JOIN public.words w ON w.id = p.b
UNION ALL
SELECT p.b, p.a, w.level FROM pairs p JOIN public.words w ON w.id = p.a
ON CONFLICT DO NOTHING;

COMMIT;
