import { describe, expect, it } from "vitest";

import { CAMERA_EFFECTS, EFFECT_TABS, QUIZ_ANSWERS, QUIZ_SPIN_SECONDS, effectsForTab, quizAnswerAt } from "@/lib/cameraEffects";
import { MAX_PHOTOS, SLIDE_SECONDS, isPhotoUrl, photoDisplayUrl, pickFromGallery, transitionFor } from "@/lib/photos";

const photo = (n: number) => ({ type: "image/jpeg", n });
const video = { type: "video/mp4", n: 0 };

describe("gallery choice", () => {
  it("takes one video", () => {
    expect(pickFromGallery([video])).toEqual({ kind: "video", file: video });
  });

  it("takes one photo or a series of up to 5 photos", () => {
    expect(pickFromGallery([photo(1)])).toEqual({ kind: "photos", files: [photo(1)], trimmed: false });
    const five = [1, 2, 3, 4, 5].map(photo);
    expect(pickFromGallery(five)).toEqual({ kind: "photos", files: five, trimmed: false });
  });

  it("keeps only the first 5 photos of a longer series", () => {
    const seven = [1, 2, 3, 4, 5, 6, 7].map(photo);
    const picked = pickFromGallery(seven);
    expect(MAX_PHOTOS).toBe(5);
    expect(picked).toEqual({ kind: "photos", files: seven.slice(0, 5), trimmed: true });
  });

  it("takes a video the phone gave without a type, by its file name", () => {
    const untyped = { type: "", name: "IMG_0042.MOV" };
    expect(pickFromGallery([untyped])).toEqual({ kind: "video", file: untyped });
  });

  it("refuses a mix of video and photos, several videos, and other files", () => {
    expect(pickFromGallery([video, photo(1)]).kind).toBe("error");
    expect(pickFromGallery([video, video]).kind).toBe("error");
    expect(pickFromGallery([{ type: "application/pdf" }]).kind).toBe("error");
  });
});

describe("photo auto-edit", () => {
  it("changes the frame every 2.5 seconds", () => {
    expect(SLIDE_SECONDS).toBe(2.5);
  });

  it("takes turns between flash, zoom and dissolve", () => {
    expect([1, 2, 3, 4].map(transitionFor)).toEqual(["flash", "zoom", "dissolve", "flash"]);
  });

  it("tells photo links from video links", () => {
    const image = "https://res.cloudinary.com/jqcbfmx0/image/upload/v1/a.jpg";
    expect(isPhotoUrl(image)).toBe(true);
    expect(isPhotoUrl(`${image}?fx=bw`)).toBe(true);
    expect(isPhotoUrl("https://res.cloudinary.com/jqcbfmx0/video/upload/v1/a.mp4")).toBe(false);
    expect(photoDisplayUrl(image)).toBe("https://res.cloudinary.com/jqcbfmx0/image/upload/q_auto,f_auto,w_1080/v1/a.jpg");
  });
});

describe("camera effects", () => {
  it("has the four tabs and the seven effects", () => {
    expect(EFFECT_TABS.map((tab) => tab.label)).toEqual(["В тренде", "Неон", "Лицо / AR", "Тесты"]);
    expect(CAMERA_EFFECTS.map((effect) => effect.label)).toEqual(["Неон Flash", "Глитч RGB", "VHS 90-е", "Киноплёнка", "Неоновые очки", "Лазеры из глаз", "Кто ты в 2027?"]);
    for (const tab of EFFECT_TABS) expect(effectsForTab(tab.id).length).toBeGreaterThan(0);
  });

  it("spins the 2027 roulette and then stops on the drawn answer", () => {
    expect(quizAnswerAt(1, 4).settled).toBe(false);
    expect(quizAnswerAt(QUIZ_SPIN_SECONDS, 4)).toEqual({ text: QUIZ_ANSWERS[4], settled: true });
  });
});
