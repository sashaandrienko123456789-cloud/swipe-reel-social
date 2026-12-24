export const DOUBLE_TAP_MS = 250;

type Handlers = { onSingle: () => void; onDouble: () => void };

/**
 * Splits taps: two taps closer than 250 ms are a double tap (and never a single one);
 * a lone tap fires as single after the 250 ms wait.
 */
export function createTapHandler({ onSingle, onDouble }: Handlers) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastTap = 0;
  return {
    /** Pass skipSingle to register the tap without scheduling the single-tap action. */
    tap(skipSingle = false) {
      const now = Date.now();
      if (now - lastTap < DOUBLE_TAP_MS) {
        if (timer) clearTimeout(timer);
        timer = null;
        lastTap = 0;
        onDouble();
        return;
      }
      lastTap = now;
      if (skipSingle) return;
      timer = setTimeout(() => {
        timer = null;
        onSingle();
      }, DOUBLE_TAP_MS);
    },
    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}
