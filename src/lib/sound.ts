import { useSyncExternalStore } from 'react';

// Sound is off until the visitor first touches the screen, then stays on for every video.
let muted = true;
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
  return useSyncExternalStore(subscribe, isMuted, () => true);
}
