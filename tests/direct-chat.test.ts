import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { UPLOAD_FOLDERS } from "@/lib/uploads/config";
import {
  canEditDirectMessage,
  canMessageRecipient,
  canonicalPair,
  DIRECT_EDIT_WINDOW_MS,
  formatChatTimestamp,
  formatDirectWithReply,
  formatMessagePreview,
  isDirectParticipant,
  parseDirectReply,
} from "@/modules/chat/rules";
import {
  deleteDirectMessageSchema,
  editDirectMessageSchema,
  sendDirectMessageSchema,
  startDirectChatSchema,
} from "@/modules/chat/schemas";
import { sendMessageSchema as sendMarketplaceMessageSchema } from "@/modules/marketplace/schemas";

describe("Direct chat rules, validation, and wiring", () => {
  it("orders participant pairs canonically and rejects self or invalid ids", () => {
    expect(canonicalPair(12, 5)).toEqual([5, 12]);
    expect(canonicalPair(3, 9)).toEqual([3, 9]);
    expect(() => canonicalPair(4, 4)).toThrow();
    expect(() => canonicalPair(0, 4)).toThrow();
  });

  it("checks participant membership and active recipient eligibility", () => {
    expect(isDirectParticipant(5, { userOneId: 5, userTwoId: 12 })).toBe(true);
    expect(isDirectParticipant(12, { userOneId: 5, userTwoId: 12 })).toBe(true);
    expect(isDirectParticipant(99, { userOneId: 5, userTwoId: 12 })).toBe(false);

    expect(canMessageRecipient(1, null)).toBe("Pengguna tidak ditemukan");
    expect(canMessageRecipient(1, { id: 2, isActive: false })).toBe("Pengguna tidak ditemukan");
    expect(canMessageRecipient(1, { id: 1, isActive: true })).toBe("Tidak dapat mengirim pesan ke diri sendiri");
    expect(canMessageRecipient(1, { id: 2, isActive: true })).toBeNull();
  });

  it("enforces 30-minute edit window, ownership, and soft-delete check", () => {
    const now = new Date("2026-12-09T10:30:00.000Z").getTime();
    const fresh = new Date(now - 5 * 60 * 1000);
    const expired = new Date(now - DIRECT_EDIT_WINDOW_MS - 1000);

    expect(canEditDirectMessage({ senderId: 7, deletedAt: null, createdAt: fresh }, 7, now)).toBe(true);
    expect(canEditDirectMessage({ senderId: 7, deletedAt: null, createdAt: fresh }, 8, now)).toBe(false);
    expect(canEditDirectMessage({ senderId: 7, deletedAt: new Date(), createdAt: fresh }, 7, now)).toBe(false);
    expect(canEditDirectMessage({ senderId: 7, deletedAt: null, createdAt: expired }, 7, now)).toBe(false);
  });

  it("formats and parses reply metadata and media previews cleanly", () => {
    const encoded = formatDirectWithReply("Halo juga", {
      id: 42,
      senderName: "Sari",
      preview: "Apa kabar?",
    });
    expect(parseDirectReply(encoded)).toEqual({
      reply: { id: 42, senderName: "Sari", preview: "Apa kabar?" },
      body: "Halo juga",
    });

    expect(formatMessagePreview(encoded, null)).toBe("Halo juga");
    expect(formatMessagePreview("", "https://res.cloudinary.com/demo/image/upload/v1/foto.jpg")).toBe("📷 Foto");
    expect(formatMessagePreview("", "https://res.cloudinary.com/demo/video/upload/v1/clip.mp4")).toBe("🎬 Video");
    expect(formatMessagePreview("", "https://media0.giphy.com/media/abc/200w.gif")).toBe("🎞️ GIF");
  });

  it("formats relative chat timestamps accurately", () => {
    const now = new Date(2026, 11, 9, 15, 0);
    expect(formatChatTimestamp(new Date(2026, 11, 8, 12, 0), now)).toBe("Kemarin");
    expect(formatChatTimestamp(new Date(2026, 11, 9, 14, 30), now)).toMatch(/14[:.]30/);
  });

  it("validates direct chat schemas for text, media-only, edit, and delete", () => {
    expect(startDirectChatSchema.safeParse({ recipientId: 2, content: "Halo" }).success).toBe(true);
    expect(
      startDirectChatSchema.safeParse({
        recipientId: 2,
        content: "",
        imageUrl: "https://media0.giphy.com/media/3o7TKSjRrfIPjeiVyM/200w.gif",
      }).success,
    ).toBe(true);
    expect(startDirectChatSchema.safeParse({ recipientId: 2, content: "   " }).success).toBe(false);

    expect(sendDirectMessageSchema.safeParse({ conversationId: 10, content: "Tes" }).success).toBe(true);
    expect(sendDirectMessageSchema.safeParse({ conversationId: 10, content: "" }).success).toBe(false);

    expect(editDirectMessageSchema.safeParse({ conversationId: 10, messageId: 1, content: "Edit" }).success).toBe(true);
    expect(editDirectMessageSchema.safeParse({ conversationId: 10, messageId: 1, content: " " }).success).toBe(false);

    expect(deleteDirectMessageSchema.safeParse({ conversationId: 10, messageId: 1 }).success).toBe(true);

    expect(sendMarketplaceMessageSchema.safeParse({ conversationId: 10, text: "Halo" }).success).toBe(true);
    expect(
      sendMarketplaceMessageSchema.safeParse({
        conversationId: 10,
        text: "",
        imageUrl: "https://media0.giphy.com/media/3o7TKSjRrfIPjeiVyM/200w.gif",
      }).success,
    ).toBe(true);
    expect(sendMarketplaceMessageSchema.safeParse({ conversationId: 10, text: "   " }).success).toBe(false);
  });

  it("registers directChat upload folder and removes dummy data from /chat page", () => {
    expect(UPLOAD_FOLDERS.directChat).toEqual(["image", "video"]);
    expect(UPLOAD_FOLDERS.marketplaceChat).toEqual(["image", "video"]);

    const chatPageSource = readFileSync(resolve(process.cwd(), "src/app/(user)/chat/page.tsx"), "utf8");
    expect(chatPageSource).not.toContain("Informatika Bergerak");
    expect(chatPageSource).not.toContain("REPO WRY REPO");
    expect(chatPageSource).not.toContain("Erlangga Y P");
    expect(chatPageSource).toContain("getAllMarketplaceConversations");

    const chatHubSource = readFileSync(resolve(process.cwd(), "src/components/chat/chat-hub.tsx"), "utf8");
    expect(chatHubSource).toContain("Marketplace");
    expect(chatHubSource).toContain("/chat/marketplace/");

    const mobileShellSource = readFileSync(resolve(process.cwd(), "src/components/mobile/mobile-shell.tsx"), "utf8");
    expect(mobileShellSource).toMatch(/chat\\\/marketplace/);
  });
});
