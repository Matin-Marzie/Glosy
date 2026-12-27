// How many finished games are remembered, and shown when a game ends
export const LAST_RESULTS = 5;

const LOSS_REWARD = 1;
// By how many games in a row were won just before this win; more pay the last
const WIN_REWARDS = [4, 3, 2];
// Added for a win with a harder word, by the word's own level
const LEVEL_BONUS = { A2: 1, B1: 1, B2: 1, C1: 2, C2: 2, EX: 2 };

/**
 * Coins for a finished game. Most games are won, so wins in a row pay less.
 * Even the lowest win pays more than a loss, so losing on purpose isn't worth it.
 *
 *                                     Level of the secret word
 *   Win                               N, A1   A2, B1, B2   C1, C2, EX
 *   First game, or after a loss         4         5            6
 *   2nd win in a row                    3         4            5
 *   3rd win in a row, or more           2         3            4
 *
 *   Loss: 1. Quitting: 0, and it isn't counted as a game.
 *
 * The games of all languages count together.
 * @param {boolean} won
 * @param {boolean[]} lastResults - the games before this one, oldest first; true = won
 * @param {string} [wordLevel] - level of the secret word, e.g. 'B1'
 */
export const getReward = (won, lastResults, wordLevel) => {
    if (!won) return LOSS_REWARD;
    const winsBefore = lastResults.length - 1 - lastResults.lastIndexOf(false);
    return WIN_REWARDS[Math.min(winsBefore, WIN_REWARDS.length - 1)] + (LEVEL_BONUS[wordLevel] ?? 0);
};
