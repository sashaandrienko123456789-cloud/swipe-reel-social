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

  it('ordinary touches do not restart playback or undo a deliberate pause', async () => {
    const { registerActiveVideo, unlockSound } = await import('@/lib/sound');
    const play = vi.fn().mockResolvedValue(undefined);
    const el = { muted: true, paused: false, play } as unknown as HTMLVideoElement;
    const dispose = registerActiveVideo({ el, hasMusic: false, mayPlay: () => true });
    unlockSound();
    expect(el.muted).toBe(false);
    unlockSound();
    unlockSound();
    expect(play).not.toHaveBeenCalled();
    dispose();
  });

  it('the next touch recovers a locally blocked video without replaying it', async () => {
    const { unlockSound, registerActiveVideo, startFeedVideo } = await import('@/lib/sound');
    unlockSound();
    const play = vi.fn().mockRejectedValueOnce(new DOMException('blocked', 'NotAllowedError')).mockResolvedValue(undefined);
    const el = { muted: false, paused: false, play } as unknown as HTMLVideoElement;
    await startFeedVideo(el, false, () => true);
    expect(el.muted).toBe(true);
    const dispose = registerActiveVideo({ el, hasMusic: false, mayPlay: () => true });
    unlockSound();
    expect(el.muted).toBe(false);
    expect(play).toHaveBeenCalledTimes(2);
    dispose();
  });

  it('pauses added music during buffering and aligns it after a seek', async () => {
    const { followVideo } = await import('@/lib/sound');
    const video = document.createElement('video');
    Object.defineProperty(video, 'paused', { value: false });
    video.currentTime = 14;
    const audio = { currentTime: 0, duration: 10, play: vi.fn().mockResolvedValue(undefined), pause: vi.fn() } as unknown as HTMLAudioElement;
    const link = followVideo(video, audio);
    expect(audio.currentTime).toBe(4);
    video.dispatchEvent(new Event('waiting'));
    expect(audio.pause).toHaveBeenCalledTimes(1);
    video.currentTime = 27;
    video.dispatchEvent(new Event('seeked'));
    expect(audio.currentTime).toBe(7);
    video.dispatchEvent(new Event('playing'));
    expect(audio.play).toHaveBeenCalledTimes(2);
    link.dispose();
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