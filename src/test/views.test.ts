import { describe, expect, it, vi } from "vitest";

import { formatCount, formatVisitTime } from "@/lib/format";
import { groupConversations, type ChatPeer } from "@/lib/chats";
import { sharedVideoId, videoLink } from "@/lib/share";
import { createViewCounter } from "@/lib/views";

describe("video view counter", () => {
  it("counts a view after 1.5 seconds of playing", () => {
    const onCount = vi.fn();
    const counter = createViewCounter(onCount);
    counter.tick(true, 1000);
    expect(onCount).not.toHaveBeenCalled();
    counter.tick(true, 500);
    expect(onCount).toHaveBeenCalledTimes(1);
  });

  it("counts at most once per showing of a slide", () => {
    const onCount = vi.fn();
    const counter = createViewCounter(onCount);
    for (let i = 0; i < 40; i += 1) counter.tick(true, 250);
    expect(onCount).toHaveBeenCalledTimes(1);
  });

  it("does not count time while the video is paused", () => {
    const onCount = vi.fn();
    const counter = createViewCounter(onCount);
    counter.tick(true, 1000);
    counter.tick(false, 5000);
    expect(onCount).not.toHaveBeenCalled();
  });

  it("shows thousands as 1.2K", () => {
    expect(formatCount(1200)).toBe("1.2K");
    expect(formatCount(0)).toBe("0");
  });
});

describe("profile guest visit time", () => {
  const now = new Date(2026, 11, 26, 15, 0);
  it("shows today's visit as «Сегодня в 12:30»", () => {
    expect(formatVisitTime(new Date(2026, 11, 26, 12, 30).toISOString(), now)).toBe("Сегодня в 12:30");
  });
  it("shows yesterday and older visits with the day", () => {
    expect(formatVisitTime(new Date(2026, 11, 25, 9, 5).toISOString(), now)).toBe("Вчера в 09:05");
    expect(formatVisitTime(new Date(2026, 11, 3, 18, 0).toISOString(), now)).toBe("3 дек в 18:00");
  });
});

describe("sharing a video", () => {
  it("makes a link that opens the same video", () => {
    const id = "11111111-2222-3333-4444-555555555555";
    const link = videoLink("https://flash.example", id);
    expect(sharedVideoId(new URL(link).search)).toBe(id);
    expect(sharedVideoId("?v=nope")).toBeNull();
  });

  it("marks a chat whose newest message is a shared video", () => {
    const me: ChatPeer = { id: "me", username: "me", display_name: "Я", avatar_url: null };
    const kate: ChatPeer = { id: "kate", username: "kate", display_name: "Катя", avatar_url: null };
    const chats = groupConversations(
      [{ id: "1", body: "Видео", video_id: "v1", created_at: "2026-01-01T10:00:00Z", sender_id: "me", recipient_id: "kate", sender: me, recipient: kate }],
      "me"
    );
    expect(chats[0]).toMatchObject({ lastIsVideo: true, fromMe: true });
  });
});
