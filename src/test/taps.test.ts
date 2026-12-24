import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTapHandler } from "@/lib/taps";

describe("single and double tap on a video", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("pauses on a single tap only after 250 ms", () => {
    const onSingle = vi.fn();
    const onDouble = vi.fn();
    const taps = createTapHandler({ onSingle, onDouble });
    taps.tap();
    vi.advanceTimersByTime(249);
    expect(onSingle).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onSingle).toHaveBeenCalledTimes(1);
    expect(onDouble).not.toHaveBeenCalled();
  });

  it("likes on two taps faster than 250 ms and never pauses", () => {
    const onSingle = vi.fn();
    const onDouble = vi.fn();
    const taps = createTapHandler({ onSingle, onDouble });
    taps.tap();
    vi.advanceTimersByTime(200);
    taps.tap();
    vi.advanceTimersByTime(1000);
    expect(onDouble).toHaveBeenCalledTimes(1);
    expect(onSingle).not.toHaveBeenCalled();
  });
});
