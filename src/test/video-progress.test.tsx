import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import VideoProgress from '@/components/VideoProgress';

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('feed seeking', () => {
  it('seeks with the keyboard without resuming a deliberately paused video', () => {
    const video = document.createElement('video');
    Object.defineProperty(video, 'duration', { value: 30 });
    video.currentTime = 10;
    video.play = vi.fn().mockResolvedValue(undefined);
    render(<VideoProgress videoRef={{ current: video }} loading={false} />);
    const slider = screen.getByRole('slider', { name: 'Перемотка видео' });
    expect(slider).toHaveAttribute('aria-valuenow', '10');
    fireEvent.keyDown(slider, { key: 'End' });
    expect(video.currentTime).toBe(30);
    fireEvent.keyDown(slider, { key: 'Home' });
    expect(video.currentTime).toBe(0);
    expect(video.play).not.toHaveBeenCalled();
  });

  it('does not allow seeking before a finite duration is available', () => {
    const video = document.createElement('video');
    render(<VideoProgress videoRef={{ current: video }} loading />);
    const slider = screen.getByRole('slider', { name: 'Перемотка видео' });
    fireEvent.keyDown(slider, { key: 'End' });
    expect(video.currentTime).toBe(0);
  });
});