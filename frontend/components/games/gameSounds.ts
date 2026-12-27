import { createCelebrationSound, QUIET_VOLUME } from '@/utils/celebrationSound';

/** A fanfare, as the screen for a won game or a completed level appears. */
export const winSound = createCelebrationSound(require('@/assets/sounds/game-win.mp3'));

/** Three falling bubble pops, as the screen for a lost game appears. */
export const loseSound = createCelebrationSound(require('@/assets/sounds/game-lose.mp3'));

/**
 * When Collect is pressed: one bubble pop, the first of the three in the
 * flashcards' batch-reward.mp3.
 */
export const collectSound = createCelebrationSound(require('@/assets/sounds/coins-collect.mp3'), QUIET_VOLUME);
