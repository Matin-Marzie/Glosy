import type { DraftSubtitleLine } from '@/types/createReel';

/** Adds a line before the first one that starts later: the order of the lines
 * is their order in the reel. */
export const insertLine = (lines: DraftSubtitleLine[], line: DraftSubtitleLine): DraftSubtitleLine[] => {
  const nextIndex = lines.findIndex((l) => l.start_time_ms > line.start_time_ms);
  return nextIndex === -1 ? [...lines, line] : [...lines.slice(0, nextIndex), line, ...lines.slice(nextIndex)];
};
