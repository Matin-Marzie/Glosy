import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

/**
 * A short sound for a celebration. One player for the whole app, created on
 * the first load() or play() and kept: the file is loaded once, and every
 * celebration after that plays it without delay. Never throws: no sound is
 * better than no celebration.
 */
export function createCelebrationSound(source: number) {
  let player: AudioPlayer | null = null;

  const load = (): AudioPlayer | null => {
    if (!player) {
      try {
        const created = createAudioPlayer(source);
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
    const loaded = load();
    if (!loaded) return;
    try {
      if (loaded.currentTime > 0.05) {
        // Not at the start (e.g. the last one was cut short): finish seeking
        // before playing. Without waiting, play() can run first, and the
        // seek then stops it.
        loaded.seekTo(0).then(() => loaded.play()).catch(() => {});
      } else {
        loaded.play();
      }
    } catch {
      // No sound
    }
  };

  return { load, play };
}
