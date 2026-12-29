import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

// Must match the backend's resend cooldown (RESEND_COOLDOWN_MS in
// emailVerificationCodeController.js and forgotPasswordController.js)
export const RESEND_COOLDOWN_SECONDS = 60;

const getSecondsLeft = (sentAt: number) => {
  const left = Math.ceil((sentAt + RESEND_COOLDOWN_SECONDS * 1000 - Date.now()) / 1000);
  // Capped too, in case the phone's clock was moved back
  return Math.min(RESEND_COOLDOWN_SECONDS, Math.max(0, left));
};

/**
 * Seconds left until another code can be requested. Worked out from the time
 * the code was sent, not by counting ticks: timers stop while the app is in
 * the background, but the server's cooldown doesn't.
 * @param lastSentAt When the code was sent (ms). Missing means just now.
 */
export function useResendCooldown(lastSentAt?: number) {
  const [sentAt, setSentAt] = useState(() => lastSentAt || Date.now());
  const [cooldown, setCooldown] = useState(() => getSecondsLeft(sentAt));

  useEffect(() => {
    const update = () => {
      const left = getSecondsLeft(sentAt);
      setCooldown(left);
      if (left === 0) clearInterval(timer);
    };
    // Twice a second, so a late tick doesn't make the countdown skip a number
    const timer = setInterval(update, 500);
    update();

    // Right as the user comes back, without waiting for the next tick
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });

    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [sentAt]);

  // Call when a new code was sent
  const restartCooldown = useCallback(() => {
    setSentAt(Date.now());
    setCooldown(RESEND_COOLDOWN_SECONDS);
  }, []);

  return { cooldown, restartCooldown };
}
