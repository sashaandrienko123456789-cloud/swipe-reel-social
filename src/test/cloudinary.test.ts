import { describe, expect, it } from "vitest";

import { coverUrl, firstFrameUrl, playbackUrl } from "@/lib/cloudinary";

const cloud = "https://res.cloudinary.com/jqcbfmx0/video/upload/v1798150289/clip.mov";

describe("video links", () => {
  it("plays Cloudinary videos through the compressed link", () => {
    expect(playbackUrl(cloud)).toBe("https://res.cloudinary.com/jqcbfmx0/video/upload/q_auto:good,f_auto,w_540/v1798150289/clip.mov");
  });

  it("leaves other video links unchanged", () => {
    expect(playbackUrl("https://example.com/a.mp4")).toBe("https://example.com/a.mp4");
  });

  it("builds the first-frame cover as a jpg for Cloudinary videos", () => {
    expect(coverUrl(cloud)).toBe("https://res.cloudinary.com/jqcbfmx0/video/upload/so_0,w_400,q_auto,f_jpg/v1798150289/clip.jpg");
  });

  it("has no cover image for other videos and points them at the first frame instead", () => {
    expect(coverUrl("https://example.com/a.mp4")).toBeNull();
    expect(firstFrameUrl("https://example.com/a.mp4")).toBe("https://example.com/a.mp4#t=0.1");
  });
});
