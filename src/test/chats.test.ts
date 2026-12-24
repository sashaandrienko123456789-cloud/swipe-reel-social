import { describe, expect, it } from "vitest";

import { groupConversations, type ChatMessageRow, type ChatPeer } from "@/lib/chats";

const me: ChatPeer = { id: "me", username: "me", display_name: "Я", avatar_url: null };
const kate: ChatPeer = { id: "kate", username: "kate", display_name: "Катя", avatar_url: null };
const max: ChatPeer = { id: "max", username: "max", display_name: "Макс", avatar_url: null };

function message(id: string, from: ChatPeer, to: ChatPeer, body: string, at: string): ChatMessageRow {
  return { id, body, created_at: at, sender_id: from.id, recipient_id: to.id, sender: from, recipient: to };
}

describe("chat list in the inbox", () => {
  it("shows one chat per person with the newest message, newest chat first", () => {
    const chats = groupConversations(
      [
        message("1", me, kate, "Привет", "2026-01-01T10:00:00Z"),
        message("2", kate, me, "Привет!", "2026-01-01T10:05:00Z"),
        message("3", max, me, "Классное видео", "2026-01-01T09:00:00Z"),
        message("4", me, max, "Спасибо", "2026-01-01T11:00:00Z"),
      ],
      "me"
    );
    expect(chats.map((chat) => chat.peer.id)).toEqual(["max", "kate"]);
    expect(chats[0]).toMatchObject({ lastBody: "Спасибо", fromMe: true });
    expect(chats[1]).toMatchObject({ lastBody: "Привет!", fromMe: false });
  });
});
