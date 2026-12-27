// An unfinished level as kept on the phone:
// { level: { boxData, gridWords, letters, reviewWordId },
//   progress: { foundWords, filledBoxes, shuffledLetters, extraWordsCollected } }

const isValid = ({ level, progress } = {}) =>
    Array.isArray(level?.boxData) && Array.isArray(level.boxData[0]) &&
    level.gridWords && typeof level.gridWords === 'object' &&
    Array.isArray(level.letters) &&
    Array.isArray(progress?.foundWords) &&
    Array.isArray(progress.filledBoxes) &&
    Array.isArray(progress.shuffledLetters) &&
    progress.shuffledLetters.length === level.letters.length &&
    Number.isInteger(progress.extraWordsCollected);

/**
 * The level to continue, or null when there's none (or it can't be read).
 * @param {Object|undefined} saved
 * @param {string[]} dueWordIds - words due now: the level's review word may
 *   have been reviewed or removed since, and then must not be rated again
 */
export const restoreLevel = (saved, dueWordIds) => {
    if (!saved || !isValid(saved)) return null;
    const { level, progress } = saved;
    return {
        ...level,
        reviewWordId: dueWordIds.includes(String(level.reviewWordId)) ? level.reviewWordId : null,
        gridWords: Object.fromEntries(Object.entries(level.gridWords).map(([word, data]) => (
            [word, { ...data, isFound: progress.foundWords.includes(word) }]
        ))),
        progress,
    };
};
