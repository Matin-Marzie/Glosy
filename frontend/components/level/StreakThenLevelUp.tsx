import React, { useEffect, useState } from 'react';
import StreakExtended from '@/components/streak/StreakExtended';
import { finishLevelUp, levelUpSound, LevelUpScreen, type LevelUp } from '@/components/level/LevelUpCelebration';
import { useProgress } from '@/context/ProgressContext';
import { useLevelCheck } from '@/hooks/useLevelCheck';

/**
 * The streak celebration and, after its CONTINUE, the level-up one if every
 * word of the user's level is now learned. So the level is checked once a day,
 * with the game that extends the streak (and when the language sheet opens).
 *
 * Used like StreakExtended; onContinue is called after the last one shown.
 */
export default function StreakThenLevelUp({ extension, onContinue, vibrationGame }: React.ComponentProps<typeof StreakExtended>) {
  const { setUserProgress } = useProgress() as unknown as { setUserProgress: (update: (prev: any) => any) => void };
  const checkLevel = useLevelCheck();
  const [levelUp, setLevelUp] = useState<LevelUp | null>(null);

  // Loaded while the streak shows, so it plays on time
  useEffect(() => {
    if (extension) levelUpSound.load();
  }, [extension]);

  if (levelUp) {
    return (
      <LevelUpScreen
        inline
        levelUp={levelUp}
        vibrationGame={vibrationGame}
        onContinue={() => {
          setUserProgress((prev) => finishLevelUp(prev, levelUp));
          setLevelUp(null);
          onContinue();
        }}
      />
    );
  }

  return (
    <StreakExtended
      extension={extension}
      vibrationGame={vibrationGame}
      onContinue={() => {
        const reached = checkLevel();
        if (reached) setLevelUp(reached);
        else onContinue();
      }}
    />
  );
}
