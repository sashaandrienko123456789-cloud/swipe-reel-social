import { describe, expect, it } from "vitest";

import { coverUrl, playbackUrl } from "@/lib/cloudinary";
import { filterCss, withFilter } from "@/lib/filters";
import { CAMERA_VIDEO_BITS, CAMERA_AUDIO_BITS, cameraVideoConstraints, DURATION_OPTIONS, formatClock, isVideoLengthAllowed, recordLimit, shouldStopRecording } from "@/lib/recording";

describe("video length rules", () => {
  it('records lighter video directly at 540p, 30 fps and 1.2–1.5 Mbps', () => {
    expect(cameraVideoConstraints('user')).toEqual({ facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 30, max: 30 } });
    expect(cameraVideoConstraints('environment').facingMode).toBe('environment');
    expect(CAMERA_VIDEO_BITS).toBeGreaterThanOrEqual(1_200_000);
    expect(CAMERA_VIDEO_BITS).toBeLessThanOrEqual(1_500_000);
    expect((CAMERA_VIDEO_BITS + CAMERA_AUDIO_BITS) * 60 / 8 / 1024 / 1024).toBeLessThan(11);
  });
  it("offers 15 s, 60 s and 5 min", () => {
    expect(DURATION_OPTIONS.map((option) => option.seconds)).toEqual([15, 60, 300]);
  });

  it("stops a recording by itself at exactly 300 seconds, never later", () => {
    expect(shouldStopRecording(299.9, 300)).toBe(false);
    expect(shouldStopRecording(300, 300)).toBe(true);
    expect(recordLimit(900)).toBe(300);
    expect(shouldStopRecording(15, 15)).toBe(true);
  });

  it("refuses gallery videos longer than 5 minutes", () => {
    expect(isVideoLengthAllowed(300)).toBe(true);
    expect(isVideoLengthAllowed(300.5)).toBe(false);
    expect(isVideoLengthAllowed(Number.NaN)).toBe(false);
  });

  it("shows the remaining time as minutes and seconds", () => {
    expect(formatClock(300)).toBe("5:00");
    expect(formatClock(8.2)).toBe("0:09");
  });
});

describe("video filters", () => {
  const cloud = "https://res.cloudinary.com/jqcbfmx0/video/upload/v1/clip.mp4";

  it("keeps the chosen filter in the link and still plays the compressed version", () => {
    const saved = withFilter(cloud, "bw");
    expect(filterCss(saved)).toBe("grayscale(1) contrast(1.1)");
    expect(playbackUrl(saved)).toBe("https://res.cloudinary.com/jqcbfmx0/video/upload/q_auto:good,f_auto,w_540/v1/clip.mp4?fx=bw");
    expect(coverUrl(saved)).toBe("https://res.cloudinary.com/jqcbfmx0/video/upload/so_0,w_400,q_auto,f_jpg/v1/clip.jpg?fx=bw");
  });

  it("leaves an unfiltered video link untouched", () => {
    expect(withFilter(cloud, "original")).toBe(cloud);
    expect(filterCss(cloud)).toBeUndefined();
  });
});

describe("sound rules", () => {
  it("starts silent until the first touch", async () => {
    const { isMuted } = await import("@/lib/sound");
    expect(isMuted()).toBe(true);
  });

  it("gives sound back at the first touch after the browser refused it", async () => {
    const { isMuted, justUnlocked, setMuted, unlockSound } = await import("@/lib/sound");
    setMuted(true);
    unlockSound();
    expect(isMuted()).toBe(false);
    expect(justUnlocked()).toBe(true);
  });

  it("keeps the chosen music volume on the track link", async () => {
    const { soundSrc, soundVolume, withVolume } = await import("@/lib/tracks");
    const link = "https://res.cloudinary.com/jqcbfmx0/video/upload/v1/track.mp3";
    expect(withVolume(link, 100)).toBe(link);
    expect(withVolume(link, 60)).toBe(`${link}#vol=60`);
    expect(soundVolume(`${link}#vol=60`)).toBe(0.6);
    expect(soundVolume(link)).toBe(1);
    expect(soundSrc(withVolume(withVolume(link, 60), 30))).toBe(link);
  });
});
