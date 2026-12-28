import { useSyncExternalStore } from 'react';

// Sound is on from the start. It turns off only while the browser refuses to play with sound
// (iPhone Safari before the first touch) and comes back at the visitor's next touch.
let muted = false;
let unlockedAt = 0;
const listeners = new Set<() => void>();

export function setMuted(next: boolean) {
  if (muted === next) return;
  muted = next;
  listeners.forEach((listener) => listener());
}

export function isMuted(): boolean {
  return muted;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useMuted(): boolean {
  return useSyncExternalStore(subscribe, isMuted, () => false);
}

type ActiveVideo = { el: HTMLVideoElement; hasMusic: boolean; mayPlay: () => boolean };
const activeVideos = new Set<ActiveVideo>();
let installed = false;

/** Turns the sound back on for the video on screen. Must run inside a touch or click. */
export function unlockSound() {
  if (!muted) return;
  unlockedAt = Date.now();
  activeVideos.forEach((entry) => {
    if (!entry.hasMusic) entry.el.muted = false;
    if (entry.mayPlay()) void entry.el.play().catch(() => undefined);
  });
  setMuted(false);
}

/** True right after a touch that only turned the sound on, so that touch does not also pause. */
export function justUnlocked(): boolean {
  return Date.now() - unlockedAt < 600;
}

/** The first touch anywhere turns the sound back on. */
function installUnlock() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  for (const type of ['touchstart', 'pointerdown', 'click'] as const) {
    window.addEventListener(type, unlockSound, { capture: true, passive: true });
  }
}

/** The video on screen registers here so the first touch anywhere can give it sound. */
export function registerActiveVideo(entry: ActiveVideo): () => void {
  activeVideos.add(entry);
  installUnlock();
  return () => {
    activeVideos.delete(entry);
  };
}

/** Keeps a music track in step with a video: starts, pauses and seeks together with it. */
export function followVideo(video: HTMLVideoElement, audio: HTMLAudioElement, mayPlay: () => boolean = () => true, onBlocked?: () => void) {
  const align = () => {
    const length = audio.duration;
    try {
      audio.currentTime = Number.isFinite(length) && length > 0 ? video.currentTime % length : 0;
    } catch {
      // not seekable yet
    }
  };
  const start = () => {
    if (video.paused || !mayPlay()) return;
    align();
    audio.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'NotAllowedError') onBlocked?.();
    });
  };
  const stop = () => audio.pause();
  video.addEventListener('play', start);
  video.addEventListener('pause', stop);
  video.addEventListener('seeked', align);
  start();
  return {
    start,
    dispose() {
      video.removeEventListener('play', start);
      video.removeEventListener('pause', stop);
      video.removeEventListener('seeked', align);
    },
  };
}

// One shared player for feed music: once a touch has started it, the phone lets it play every next track.
let music: HTMLAudioElement | null = null;
let musicOwner: object | null = null;

/** Plays a video's chosen track alongside it in the feed. Returns the function that stops it. */
export function playMusicWith(video: HTMLVideoElement, url: string, volume: number): () => void {
  if (!music) {
    music = new Audio();
    music.loop = true;
    music.preload = 'auto';
  }
  const audio = music;
  if (audio.src !== url) audio.src = url;
  audio.volume = volume;
  musicOwner = video;
  const link = followVideo(video, audio, () => !muted, () => setMuted(true));
  const onSoundChange = () => {
    if (muted) audio.pause();
    else link.start();
  };
  listeners.add(onSoundChange);
  return () => {
    listeners.delete(onSoundChange);
    link.dispose();
    if (musicOwner === video) {
      audio.pause();
      musicOwner = null;
    }
  };
}

/**
 * Plays a photo post's track in the feed: there is no video to follow, so the track runs by itself.
 * It respects the global sound state and comes back at the first touch when the phone refused it.
 */
export function playMusicAlone(url: string, volume: number, mayPlay: () => boolean = () => true) {
  installUnlock();
  if (!music) {
    music = new Audio();
    music.loop = true;
    music.preload = 'auto';
  }
  const audio = music;
  audio.src = url;
  audio.volume = volume;
  const owner = {};
  musicOwner = owner;
  const start = () => {
    if (muted || !mayPlay() || musicOwner !== owner) return;
    audio.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'NotAllowedError') setMuted(true);
    });
  };
  const onSoundChange = () => {
    if (muted) audio.pause();
    else start();
  };
  listeners.add(onSoundChange);
  start();
  return {
    start,
    pause() {
      if (musicOwner === owner) audio.pause();
    },
    dispose() {
      listeners.delete(onSoundChange);
      if (musicOwner === owner) {
        audio.pause();
        musicOwner = null;
      }
    },
  };
}
