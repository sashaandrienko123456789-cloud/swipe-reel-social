import { describe, expect, it, vi } from "vitest";

import { compressedSize, prepareVideo, shouldCompress, sizeSummary } from "@/lib/compress";
import { feedLoad } from "@/lib/swipe";

const MB = 1024 * 1024;

describe("video compression rules", () => {
  it('sends the smaller file and keeps the original when encoding fails or increases size', async () => {
    const original = new File([new Uint8Array(5 * MB)], 'clip.mp4', { type: 'video/mp4' });
    const smaller = new File([new Uint8Array(MB)], 'small.webm', { type: 'video/webm' });
    const signal = new AbortController().signal;
    expect(await prepareVideo(original, vi.fn(), signal, vi.fn().mockResolvedValue(smaller))).toBe(smaller);
    expect(await prepareVideo(original, vi.fn(), signal, vi.fn().mockRejectedValue(new Error('unsupported')))).toBe(original);
    expect(await prepareVideo(original, vi.fn(), signal, vi.fn().mockResolvedValue(original))).toBe(original);
  });

  it('never encodes small files and never uploads after cancellation', async () => {
    const encode = vi.fn();
    const small = new File(['small'], 'clip.mp4');
    const controller = new AbortController();
    expect(await prepareVideo(small, vi.fn(), controller.signal, encode)).toBe(small);
    expect(encode).not.toHaveBeenCalled();
    controller.abort();
    await expect(prepareVideo(small, vi.fn(), controller.signal, encode)).rejects.toMatchObject({ name: 'AbortError' });
  });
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
  it("preloads the next video and retains the previous video element", () => {
    expect(feedLoad(0)).toBe("auto");
    expect(feedLoad(1)).toBe("auto");
    expect(feedLoad(-1)).toBe("metadata");
    expect(feedLoad(2)).toBe("none");
  });
});
