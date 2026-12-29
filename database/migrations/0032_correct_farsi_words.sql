-- Corrects the spelling of six Farsi words, and removes تایِخ: a misspelling of
-- تاریخ, which has its own record (200558).
--
-- Deleting a word also deletes it from the vocabulary of its users. The three
-- who had تایِخ also have تاریخ, and none had reviewed it.
--
-- Rows are matched on id and old spelling, so running it again changes nothing.

BEGIN;

UPDATE public.words w
SET written_form = v.new_form
FROM (VALUES
    (200493, 'بِه دُنیا آمَدَن', 'به دُنیا آمَدَن'),
    (200518, 'بَعدَش', 'بَعدِش'),
    (200528, 'بَین', 'بِین'),
    (200555, 'تا حالا', 'تاحالا'),
    (200589, 'ثَبت‌نام کَردَن', 'ثَبتِ‌نام کَردَن'),
    (200873, 'میدان', 'مِیدان')
) AS v (id, old_form, new_form)
WHERE w.id = v.id AND w.language_id = 3 AND w.written_form = v.old_form;

DELETE FROM public.words
WHERE id = 200560 AND language_id = 3 AND written_form = 'تایِخ';

COMMIT;
