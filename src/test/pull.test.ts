import { describe, expect, it } from 'vitest';
import { PULL_THRESHOLD, pullOffset, pullProgress, shouldRefresh } from '@/lib/pull';

describe('pull to refresh', () => {
  it('refreshes only when the screen was pulled down by 60px or more', () => {
    expect(PULL_THRESHOLD).toBe(60);
    expect(shouldRefresh(59)).toBe(false);
    expect(shouldRefresh(60)).toBe(true);
    expect(shouldRefresh(200)).toBe(true);
    expect(shouldRefresh(-80)).toBe(false);
  });

  it('slides the indicator with the finger, then resists and stops', () => {
    expect(pullOffset(-10)).toBe(0);
    expect(pullOffset(30)).toBe(30);
    expect(pullOffset(60)).toBe(60);
    expect(pullOffset(100)).toBe(72);
    expect(pullOffset(5000)).toBe(96);
  });

  it('fills the circle as the pull nears the threshold', () => {
    expect(pullProgress(0)).toBe(0);
    expect(pullProgress(30)).toBe(0.5);
    expect(pullProgress(300)).toBe(1);
  });
});
