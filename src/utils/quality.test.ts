import { describe, it, expect } from 'vitest';

import {
  isHd,
  parseDefaultQuality,
  pickTargetHeight,
  uniqueHeights,
} from './quality';

// The six levels seen on a VBTV replay; other videos can offer different ones.
const VBTV = [180, 270, 360, 540, 720, 1080];

describe('parseDefaultQuality', () => {
  it('keeps the two defaults', () => {
    expect(parseDefaultQuality('auto')).toBe('auto');
    expect(parseDefaultQuality('highest')).toBe('highest');
  });

  it('reads anything else, including heights older builds stored, as auto', () => {
    expect(parseDefaultQuality(undefined)).toBe('auto');
    expect(parseDefaultQuality(720)).toBe('auto');
    expect(parseDefaultQuality('1080')).toBe('auto');
    expect(parseDefaultQuality('hd')).toBe('auto');
  });
});

describe('uniqueHeights', () => {
  it('dedupes, drops junk, and sorts tallest first', () => {
    expect(uniqueHeights([360, 1080, undefined, 360, 0, null, NaN, 720])).toEqual([1080, 720, 360]);
  });
});

describe('pickTargetHeight', () => {
  it('returns null for auto', () => {
    expect(pickTargetHeight(VBTV, 'auto')).toBeNull();
  });

  it('picks the tallest for highest', () => {
    expect(pickTargetHeight(VBTV, 'highest')).toBe(1080);
    expect(pickTargetHeight([360, 720], 'highest')).toBe(720);
  });

  it('picks an exact match', () => {
    expect(pickTargetHeight(VBTV, 540)).toBe(540);
  });

  it('falls to the nearest lower height when the chosen one is missing', () => {
    expect(pickTargetHeight([360, 720], 1080)).toBe(720);
    expect(pickTargetHeight([360, 720], 540)).toBe(360);
  });

  it('uses the lowest when nothing is that low', () => {
    expect(pickTargetHeight([360, 720], 180)).toBe(360);
  });

  it('returns null when there are no levels yet', () => {
    expect(pickTargetHeight([], 720)).toBeNull();
    expect(pickTargetHeight([undefined], 720)).toBeNull();
  });
});

describe('isHd', () => {
  it('counts 1080p and up', () => {
    expect(isHd(1080)).toBe(true);
    expect(isHd(1440)).toBe(true);
    expect(isHd(720)).toBe(false);
    expect(isHd(null)).toBe(false);
  });
});
