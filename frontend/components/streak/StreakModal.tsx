import React, { useEffect } from 'react';
import { Modal } from 'react-native';
import { streakSound } from '@/components/streak/StreakExtended';

type Props = {
  visible: boolean;
  // Android's back button
  onClose: () => void;
  /** <StreakExtended> or <StreakThenLevelUp> */
  children: React.ReactNode;
};

/**
 * Shows the streak celebration over the whole screen, header and tab bar
 * included. For normal screens; the games' finish screens are already Modals,
 * and place the celebration inside those (iOS can't stack two).
 */
export default function StreakModal({ visible, onClose, children }: Props) {
  // The children are only mounted while it's visible: loaded here, so the
  // sound plays the moment the celebration appears
  useEffect(() => {
    streakSound.load();
  }, []);

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {children}
    </Modal>
  );
}
