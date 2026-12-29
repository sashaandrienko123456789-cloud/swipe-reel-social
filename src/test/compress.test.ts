import { describe, expect, it } from "vitest";

import { compressedSize, shouldCompress, sizeSummary } from "@/lib/compress";
import { feedLoad } from "@/lib/swipe";

const MB = 1024 * 1024;

describe("video compression rules", () => {
  it("leaves videos under 4 MB as they are", () => {
    expect(shouldCompress(3.9 * MB)).toBe(false);
    expect(shouldCompress(4 * MB)).toBe(true);
    expect(shouldCompress(40 * MB)).toBe(true);
  });

  it("limits the width to 540 px and keeps the proportions", () => {
    expect(compressedSize(1080, 1920)).toEqual({ width: 540, height: 960 });
    expect(compressedSize(1920, 1080)).toEqual({ width: 540, height: 304 });
    expect(compressedSize(360, 640)).toEqual({ width: 360, height: 640 });
  });

  it("shows the size before and after with the saved percent", () => {
    expect(sizeSummary(20 * MB, 5 * MB)).toBe("Размер: 20,0 МБ → 5,0 МБ (сжато на 75%)");
    expect(sizeSummary(2.5 * MB, null)).toBe("Размер: 2,5 МБ (без сжатия)");
    expect(sizeSummary(5 * MB, 6 * MB)).toBe("Размер: 5,0 МБ (без сжатия)");
  });
});

describe("feed loading rules", () => {
  it("loads the current video in full, the next one lightly and only covers for the rest", () => {
    expect(feedLoad(0)).toBe("auto");
    expect(feedLoad(1)).toBe("metadata");
    expect(feedLoad(-1)).toBe("none");
    expect(feedLoad(2)).toBe("none");
  });
});
