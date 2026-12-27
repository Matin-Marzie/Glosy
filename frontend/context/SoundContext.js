import { createContext, useContext, useEffect, useMemo } from 'react';
import { usePersistedState } from '../hooks/usePersistedState';
import { DEFAULT_SOUND_SETTINGS, STORAGE_KEYS, validators } from '../constants/defaults';
import { setSoundsEnabled } from '../utils/celebrationSound';

/**
 * @typedef {Object} SoundContextType
 * @property {{ enabled: boolean }} soundSettings
 * @property {Function} setSoundSettings
 */

/** @type {import('react').Context<SoundContextType>} */
const SoundContext = createContext({});

export const SoundProvider = ({ children }) => {
  const { value: soundSettings, setValue: setSoundSettings } = usePersistedState(
    STORAGE_KEYS.SOUND_SETTINGS, DEFAULT_SOUND_SETTINGS, validators.soundSettings
  );

  // The sounds are played from outside React
  useEffect(() => {
    setSoundsEnabled(soundSettings.enabled);
  }, [soundSettings.enabled]);

  const value = useMemo(() => ({ soundSettings, setSoundSettings }), [soundSettings, setSoundSettings]);

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
};

// Custom hook to use the SoundContext
export const useSoundSettings = () => {
  const context = useContext(SoundContext);
  if (!context) {
    throw new Error('useSoundSettings must be used within a SoundProvider');
  }
  return context;
};

export default SoundContext;
