/** Encode while recording, never transcode a finished gallery video. */
export const CAMERA_VIDEO_BITS = 1_300_000;
export const CAMERA_AUDIO_BITS = 96_000;
export function cameraVideoConstraints(facingMode: 'user' | 'environment'): MediaTrackConstraints {
  return { facingMode, width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 30, max: 30 } };
}

/** Hard cap for any video: recorded or picked from the gallery. */
export const MAX_RECORD_SECONDS = 300;

export const DURATION_OPTIONS = [
  { seconds: 15, label: '15 с' },
  { seconds: 60, label: '60 с' },
  { seconds: 300, label: '5 мин' },
] as const;

export const TIMER_DELAYS = [0, 3, 10] as const;

/** Seconds after which a recording stops by itself, never above the hard cap. */
export function recordLimit(chosenSeconds: number): number {
  return Math.min(Math.max(chosenSeconds, 1), MAX_RECORD_SECONDS);
}

export function shouldStopRecording(elapsedSeconds: number, chosenSeconds: number): boolean {
  return elapsedSeconds >= recordLimit(chosenSeconds);
}

/** A ready-made video is accepted only when its length is known and at most 5 minutes. */
export function isVideoLengthAllowed(durationSeconds: number): boolean {
  return Number.isFinite(durationSeconds) && durationSeconds > 0 && durationSeconds <= MAX_RECORD_SECONDS;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
