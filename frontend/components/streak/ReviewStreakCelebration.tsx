import React, { useEffect, useState } from 'react';
import { useIsFocused } from 'expo-router/react-navigation';
import StreakExtended from '@/components/streak/StreakExtended';
import { useStreakLostMessage } from '@/components/streak/StreakLostModal';
import StreakModal from '@/components/streak/StreakModal';
import { useStreak } from '@/context/StreakContext';
import { useLevelCheck } from '@/hooks/useLevelCheck';

// Lets the closing screen go first: iOS can't open a Modal over one that's closing
const SHOW_DELAY_MS = 700;

/**
 * Over the tabs: the streak celebration of the card review, when that screen
 * was closed before showing it. A Modal goes away with the screen it's in.
 */
export default function ReviewStreakCelebration() {
  const { reviewStreak, setReviewStreak } = useStreak();
  const { lostStreak, offline } = useStreakLostMessage();
  const checkLevel = useLevelCheck();
  // Not while the card review is open: it shows its own
  const canShow = useIsFocused() && !!reviewStreak && !lostStreak && !offline;
  const [isShown, setIsShown] = useState(false);

  useEffect(() => {
    if (!canShow) {
      setIsShown(false);
      return;
    }
    const timer = setTimeout(() => setIsShown(true), SHOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [canShow]);

  // A level-up found here is shown by LevelUpCelebration
  const handleClose = () => {
    setReviewStreak(null);
    checkLevel();
  };

  const visible = isShown && canShow;
  return (
    <StreakModal visible={visible} onClose={handleClose}>
      <StreakExtended extension={visible ? reviewStreak : null} onContinue={handleClose} />
    </StreakModal>
  );
}
