/** Finger travel, in px, after which releasing the screen starts a refresh. */
export const PULL_THRESHOLD = 60;
const MAX_OFFSET = 96;

/** Whether letting go after pulling down by `distance` px starts a refresh. */
export function shouldRefresh(distance: number): boolean {
  return distance >= PULL_THRESHOLD;
}

/** How far the indicator has slid out: follows the finger up to the threshold, then resists. */
export function pullOffset(distance: number): number {
  if (distance <= 0) return 0;
  if (distance <= PULL_THRESHOLD) return distance;
  return Math.min(MAX_OFFSET, PULL_THRESHOLD + (distance - PULL_THRESHOLD) * 0.3);
}

/** Share of the threshold already pulled, from 0 to 1, for the circular indicator. */
export function pullProgress(distance: number): number {
  return Math.max(0, Math.min(1, distance / PULL_THRESHOLD));
}
