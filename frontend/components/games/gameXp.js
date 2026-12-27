// XP for a finished game: a Wordle, won or lost, and a completed Word of Wonders level
export const WORDLE_XP = 1;
export const WORD_OF_WONDERS_XP = 3;

/** The user's progress with `xp` added to the language they're learning. */
export const addXp = (progress, xp) => ({
    ...progress,
    languages: progress.languages?.map((l) => (
        l.is_current_language ? { ...l, experience: (l.experience || 0) + xp } : l
    )),
});
