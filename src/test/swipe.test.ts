import { describe, expect, it } from "vitest";

import { swipeStep } from "@/lib/swipe";

describe("feed swipe", () => {
  it("turns to the next video on a quick short flick up", () => {
    expect(swipeStep(-40, 80, 700)).toBe(1);
  });

  it("turns to the previous video on a quick short flick down", () => {
    expect(swipeStep(40, 80, 700)).toBe(-1);
  });

  it("turns on a long slow drag", () => {
    expect(swipeStep(-90, 900, 700)).toBe(1);
  });

  it("stays on a short slow drag and on a tiny twitch", () => {
    expect(swipeStep(-40, 900, 700)).toBe(0);
    expect(swipeStep(-12, 20, 700)).toBe(0);
  });
});
