import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('feed sound', () => {
  beforeEach(() => vi.resetModules());

  it('starts silent and preserves sound for each subsequent video after the first touch', async () => {
    const { isMuted, unlockSound, startFeedVideo } = await import('@/lib/sound');
    const el = { muted: false, play: vi.fn().mockResolvedValue(undefined) } as unknown as HTMLVideoElement;
    expect(isMuted()).toBe(true);
    await startFeedVideo(el, false, () => true);
    expect(el.muted).toBe(true);
    unlockSound();
    await startFeedVideo(el, false, () => true);
    expect(el.muted).toBe(false);
    const next = { muted: true, play: vi.fn().mockResolvedValue(undefined) } as unknown as HTMLVideoElement;
    await startFeedVideo(next, false, () => true);
    expect(next.muted).toBe(false);
  });

  it('falls back locally for a blocked video without muting all subsequent videos', async () => {
    const { unlockSound, startFeedVideo, isMuted } = await import('@/lib/sound');
    unlockSound();
    const play = vi.fn().mockRejectedValueOnce(new DOMException('blocked', 'NotAllowedError')).mockResolvedValue(undefined);
    const el = { muted: false, play } as unknown as HTMLVideoElement;
    await startFeedVideo(el, false, () => true);
    expect(el.muted).toBe(true);
    expect(play).toHaveBeenCalledTimes(2);
    expect(isMuted()).toBe(false);
    await startFeedVideo(el, false, () => true);
    expect(el.muted).toBe(true);
  });

  it('does not start an inactive or deliberately paused video', async () => {
    const { startFeedVideo } = await import('@/lib/sound');
    const play = vi.fn();
    await startFeedVideo({ play } as unknown as HTMLVideoElement, false, () => false);
    expect(play).not.toHaveBeenCalled();
  });

  it('does not mute after an interrupted play and keeps a separate music video silent', async () => {
    const { startFeedVideo, unlockSound, isMuted } = await import('@/lib/sound');
    unlockSound();
    const el = { muted: false, play: vi.fn().mockRejectedValue(new DOMException('interrupted', 'AbortError')) } as unknown as HTMLVideoElement;
    await startFeedVideo(el, false, () => true);
    expect(el.muted).toBe(false);
    expect(isMuted()).toBe(false);
    await startFeedVideo(el, true, () => true);
    expect(el.muted).toBe(true);
  });
});