-- Writes دوشَنبه and چَهارشَنبه without a semi-space again. 0048 had added one.
-- The other weekdays keep theirs.
--
-- Running it again changes nothing.

BEGIN;

UPDATE public.words w
SET written_form = v.new_form
FROM (VALUES
    (203844, 'دو‌شَنبه', 'دوشَنبه'),
    (204190, 'چَهار‌شَنبه', 'چَهارشَنبه')
) AS v (id, old_form, new_form)
WHERE w.id = v.id AND w.written_form = v.old_form;

COMMIT;
