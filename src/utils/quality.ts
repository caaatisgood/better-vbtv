// 'auto' — leave the player's adaptive bitrate alone (every level enabled).
// 'highest' — lock to the tallest level the current video offers.
export const DEFAULT_QUALITIES = ['auto', 'highest'] as const;
export type DefaultQuality = (typeof DEFAULT_QUALITIES)[number];
export type ChosenQuality = DefaultQuality | number;

// window.postMessage tags between the content script and the main-world script.
export const QUALITY_MSG_FROM_MAIN = 'better-vbtv:quality:main';
export const QUALITY_MSG_FROM_EXT = 'better-vbtv:quality:ext';

export type MainToExtMessage =
  | { source: typeof QUALITY_MSG_FROM_MAIN; type: 'ready' }
  | { source: typeof QUALITY_MSG_FROM_MAIN; type: 'levels'; heights: number[]; selectedHeight: number | null };

export type ExtToMainMessage = { source: typeof QUALITY_MSG_FROM_EXT; type: 'set'; chosen: ChosenQuality };

export function parseDefaultQuality(value: unknown): DefaultQuality {
  return value === 'highest' ? 'highest' : 'auto';
}

export function uniqueHeights(heights: Array<number | undefined | null>): number[] {
  const set = new Set<number>();
  for (const h of heights) {
    if (typeof h === 'number' && Number.isFinite(h) && h > 0) set.add(h);
  }
  return [...set].sort((a, b) => b - a);
}

export function pickTargetHeight(heights: Array<number | undefined | null>, chosen: ChosenQuality): number | null {
  if (chosen === 'auto') return null;

  const available = uniqueHeights(heights);
  if (available.length === 0) return null;
  if (chosen === 'highest') return available[0];

  return available.find((h) => h <= chosen) ?? available[available.length - 1];
}

export function isHd(videoHeight: number | null): boolean {
  return videoHeight !== null && videoHeight >= 1080;
}

export function qualityLabel(quality: ChosenQuality): string {
  if (quality === 'auto') return 'Auto';
  if (quality === 'highest') return 'Highest available';
  return `${quality}p`;
}
