-- Adds 30 words that the subtitles of the sedkhareji reels use, and that the
-- Farsi dictionary didn't have.
--
-- Translations that are words in the dictionary are linked in both directions;
-- the others are plain text (see 0024).
--
-- Running it again changes nothing.

BEGIN;

INSERT INTO public.words (id, written_form, part_of_speech, image_url, audio_url, language_id, level, article)
SELECT v.id, v.written_form, v.part_of_speech, NULL, NULL, 3, v.level, NULL
FROM (VALUES
    (214425, 'مَگَر', 'conjunction', 'B1'),
    (214426, 'حَنا', 'noun', 'B2'),
    (214427, 'رَنگساژ', 'noun', 'C1'),
    (214428, 'کارگَری', 'noun', 'B1'),
    (214429, 'زَحمَت‌کِش', 'adjective', 'B2'),
    (214430, 'نوکَری', 'noun', 'C1'),
    (214431, 'کُلفَت', 'noun', 'B2'),
    (214432, 'ناشُکری', 'noun', 'B2'),
    (214433, 'مُفت‌خور', 'noun', 'B2'),
    (214434, 'صَدَقه', 'noun', 'B1'),
    (214435, 'سِتاندَن', 'verb', 'C1'),
    (214436, 'صَرفه‌جویی', 'noun', 'B1'),
    (214437, 'وُسع', 'noun', 'C1'),
    (214438, 'گُرده', 'noun', 'C1'),
    (214439, 'مَحرَم', 'noun', 'C1'),
    (214440, 'اَلَکی', 'adverb', 'B1'),
    (214441, 'باریکَلّا', 'interjection', 'A2'),
    (214442, 'ناسَلامَتی', 'adverb', 'B2'),
    (214443, 'آخ', 'interjection', 'A2'),
    (214444, 'صَلَوات', 'noun', 'C1'),
    (214445, 'یه‌جوری', 'adverb', 'B1'),
    (214446, 'دَرَجه‌یِک', 'adjective', 'B1'),
    (214447, 'بَسی', 'adverb', 'C1'),
    (214448, 'بَنده', 'pronoun', 'B2'),
    (214449, 'پا شُدَن', 'verb', 'A2'),
    (214450, 'پاس داشتَن', 'verb', 'C1'),
    (214451, 'رو به راه', 'adjective', 'B2'),
    (214452, 'دَوا', 'noun', 'B1'),
    (214453, 'خامه', 'noun', 'A2'),
    (214454, 'قَلَمی', 'adjective', 'C1')
) AS v (id, written_form, part_of_speech, level)
WHERE NOT EXISTS (
    SELECT 1 FROM public.words w WHERE w.language_id = 3 AND w.written_form = v.written_form
);

WITH pairs (a, b) AS (
    SELECT w.id, other.id
    FROM (VALUES
        ('مَگَر', 2537, 'unless'),
        ('مَگَر', 100505, 'μήπως'),
        ('کارگَری', 8825, 'labor'),
        ('نوکَری', 6717, 'servitude'),
        ('کُلفَت', 2406, 'servant'),
        ('صَدَقه', 992, 'charity'),
        ('سِتاندَن', 627, 'take'),
        ('سِتاندَن', 1501, 'receive'),
        ('سِتاندَن', 100593, 'παίρνω'),
        ('صَرفه‌جویی', 3639, 'saving'),
        ('صَرفه‌جویی', 105527, 'εξοικονόμηση'),
        ('صَرفه‌جویی', 100549, 'οικονομία'),
        ('وُسع', 3328, 'means'),
        ('وُسع', 100218, 'δυνατότητα'),
        ('گُرده', 77, 'back'),
        ('گُرده', 101548, 'πλάτη'),
        ('مَحرَم', 10528, 'confidant'),
        ('مَحرَم', 147089, 'έμπιστος'),
        ('اَلَکی', 3063, 'fake'),
        ('اَلَکی', 107375, 'ψεύτικος'),
        ('باریکَلّا', 7418, 'well done'),
        ('باریکَلّا', 125137, 'μπράβο'),
        ('آخ', 504, 'oh'),
        ('آخ', 104958, 'αχ'),
        ('یه‌جوری', 3695, 'somehow'),
        ('یه‌جوری', 101328, 'κάπως'),
        ('بَسی', 465, 'much'),
        ('بَسی', 100678, 'πολύ'),
        ('بَنده', 3687, 'slave'),
        ('بَنده', 105311, 'δούλος'),
        ('رو به راه', 108225, 'τακτοποιημένος'),
        ('دَوا', 1346, 'medicine'),
        ('دَوا', 4861, 'remedy'),
        ('دَوا', 101765, 'φάρμακο'),
        ('خامه', 159, 'cream'),
        ('خامه', 103163, 'κρέμα'),
        ('قَلَمی', 102300, 'λεπτός')
    ) AS v (written_form, other_id, other_form)
    JOIN public.words w ON w.language_id = 3 AND w.written_form = v.written_form
    JOIN public.words other ON other.id = v.other_id AND other.written_form = v.other_form
)
INSERT INTO public.word_translations (word_id, translation_word_id, level)
SELECT p.a, p.b, w.level FROM pairs p JOIN public.words w ON w.id = p.b
UNION ALL
SELECT p.b, p.a, w.level FROM pairs p JOIN public.words w ON w.id = p.a
ON CONFLICT DO NOTHING;

INSERT INTO public.word_translations (word_id, text, text_language_id)
SELECT w.id, v.text, l.id
FROM (VALUES
    ('مَگَر', 'en', 'but (in questions: don''t you…?)'),
    ('مَگَر', 'el', 'εκτός αν'),
    ('حَنا', 'en', 'henna'),
    ('حَنا', 'el', 'χένα'),
    ('رَنگساژ', 'en', 'hair toner'),
    ('رَنگساژ', 'el', 'ημιμόνιμη βαφή μαλλιών'),
    ('کارگَری', 'en', 'manual work'),
    ('کارگَری', 'el', 'εργατική δουλειά'),
    ('زَحمَت‌کِش', 'en', 'hard-working'),
    ('زَحمَت‌کِش', 'el', 'εργατικός'),
    ('نوکَری', 'en', 'being a servant'),
    ('نوکَری', 'el', 'δουλειά του υπηρέτη'),
    ('کُلفَت', 'en', 'maid'),
    ('کُلفَت', 'el', 'υπηρέτρια'),
    ('ناشُکری', 'en', 'ingratitude'),
    ('ناشُکری', 'el', 'αχαριστία'),
    ('مُفت‌خور', 'en', 'freeloader'),
    ('مُفت‌خور', 'el', 'τζαμπατζής'),
    ('صَدَقه', 'en', 'alms'),
    ('صَدَقه', 'el', 'ελεημοσύνη'),
    ('اَلَکی', 'en', 'for no reason'),
    ('اَلَکی', 'el', 'χωρίς λόγο'),
    ('ناسَلامَتی', 'en', 'after all (ironic)'),
    ('ناسَلامَتی', 'el', 'υποτίθεται (ειρωνικά)'),
    ('آخ', 'en', 'ouch'),
    ('صَلَوات', 'en', 'blessing on the Prophet'),
    ('صَلَوات', 'el', 'ευλογία στον Προφήτη'),
    ('دَرَجه‌یِک', 'en', 'first-class'),
    ('دَرَجه‌یِک', 'el', 'πρώτης τάξεως'),
    ('بَنده', 'en', 'I (humble)'),
    ('بَنده', 'el', 'εγώ (ταπεινά)'),
    ('پا شُدَن', 'en', 'get up'),
    ('پا شُدَن', 'en', 'stand up'),
    ('پا شُدَن', 'el', 'σηκώνομαι'),
    ('پاس داشتَن', 'en', 'cherish'),
    ('پاس داشتَن', 'el', 'τιμώ'),
    ('رو به راه', 'en', 'in order, going well'),
    ('قَلَمی', 'en', 'slender')
) AS v (written_form, code, text)
JOIN public.words w ON w.language_id = 3 AND w.written_form = v.written_form
JOIN public.languages l ON l.code = v.code
ON CONFLICT DO NOTHING;

COMMIT;
