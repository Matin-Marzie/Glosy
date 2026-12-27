import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

// From 0 to 1; the files are near full level. Quiet is for sounds heard often.
const VOLUME = 0.5;
export const QUIET_VOLUME = 0.3;

// The user's setting, kept up to date by SoundContext
let soundsEnabled = true;
export const setSoundsEnabled = (enabled: boolean) => {
  soundsEnabled = enabled;
};

// Silent when the phone is, and over the user's music instead of pausing it.
// Android does the opposite of both until a mode is set.
let isAudioModeSet = false;
const setAudioMode = () => {
  if (isAudioModeSet) return;
  isAudioModeSet = true;
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {
    isAudioModeSet = false;
  });
};

/**
 * A short sound for a celebration. One player for the whole app, created on
 * the first load() or play() and kept: the file is loaded once, and every
 * celebration after that plays it without delay. Never throws: no sound is
 * better than no celebration.
 */
export function createCelebrationSound(source: number, volume = VOLUME) {
  let player: AudioPlayer | null = null;
  // Changed by every play() and stop(), so a play() still seeking knows it's outdated
  let latest = 0;

  const load = (): AudioPlayer | null => {
    if (!player) {
      try {
        setAudioMode();
        const created = createAudioPlayer(source);
        created.volume = volume;
        // When it finishes, go back to the start right away, so the next
        // celebration only has to call play(). A finished player otherwise
        // stays at its end, and play() there does nothing.
        created.addListener('playbackStatusUpdate', (status) => {
          if (status.didJustFinish) {
            created.pause();
            created.seekTo(0).catch(() => {});
          }
        });
        player = created;
      } catch {
        // Stays null; tried again next time
      }
    }
    return player;
  };

  const play = () => {
    if (!soundsEnabled) return;
    const current = ++latest;
    const loaded = load();
    if (!loaded) return;
    try {
      if (loaded.currentTime > 0.05) {
        // Not at the start (e.g. the last one was cut short): finish seeking
        // before playing. Without waiting, play() can run first, and the
        // seek then stops it.
        loaded.seekTo(0).then(() => {
          if (current === latest) loaded.play();
        }).catch(() => {});
      } else {
        loaded.play();
      }
    } catch {
      // No sound
    }
  };

  // For a celebration that's closed before its sound ends
  const stop = () => {
    latest++;
    if (!player) return;
    try {
      player.pause();
      player.seekTo(0).catch(() => {});
    } catch {
      // Nothing to stop
    }
  };

  return { load, play, stop };
}
