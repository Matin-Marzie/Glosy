import { describeLevelUp, type LevelUp } from '@/components/level/LevelUpCelebration';
import { useDictionaryContext } from '@/context/DictionaryContext';
import { useProgress } from '@/context/ProgressContext';
import { useVocabularyContext } from '@/context/VocabularyContext';
import { getLevelProgress, getPendingLevelUp, getReachedLevel, type LevelLanguage } from '@/utils/levelProgress';

/**
 * Returns a function that moves the current language up if its level is fully
 * learned, and gives the level-up to celebrate, or null if there's none. It
 * goes through the whole dictionary: call it now and then, not on every review.
 */
export function useLevelCheck() {
  const { userProgress, setUserProgress } = useProgress() as unknown as {
    userProgress: { languages?: LevelLanguage[] } | null;
    setUserProgress: (update: (prev: any) => any) => void;
  };
  const { userVocabulary } = useVocabularyContext() as any;
  const { dictionary } = useDictionaryContext() as any;

  return (): LevelUp | null => {
    const language = userProgress?.languages?.find((l) => l.is_current_language);
    if (!language || !dictionary?.words || dictionary.language_code !== language.learning_language?.code) return null;

    const level = language.proficiency_level || 'N';
    const reached = getReachedLevel(dictionary.words, userVocabulary, level);
    // From the level before an earlier level-up that wasn't seen, if any
    const from = getPendingLevelUp(language)?.from ?? level;
    if (reached === from) return null;

    const { percent } = getLevelProgress(dictionary.words, userVocabulary, reached);
    setUserProgress((prev) => ({
      ...prev,
      languages: prev.languages.map((l: LevelLanguage) => (
        l.is_current_language && l.id === language.id
          ? { ...l, proficiency_level: reached, level_percent: percent, level_up_from: from }
          : l
      )),
    }));
    return describeLevelUp(language, { from, to: reached });
  };
}
