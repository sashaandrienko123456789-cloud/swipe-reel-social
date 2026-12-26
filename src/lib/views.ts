/** A view counts once the video has really played this long on screen. */
export const VIEW_AFTER_MS = 1500;

/** Counts one view per showing of a slide: only playing time adds up, and it fires once. */
export function createViewCounter(onCount: () => void) {
  let watched = 0;
  let counted = false;
  return {
    tick(playing: boolean, elapsedMs: number) {
      if (counted || !playing) return;
      watched += elapsedMs;
      if (watched >= VIEW_AFTER_MS) {
        counted = true;
        onCount();
      }
    },
  };
}
