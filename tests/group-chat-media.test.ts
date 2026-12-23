import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { UPLOAD_FOLDERS, UPLOAD_RULES } from "@/lib/uploads/config";
import { sendMessageSchema } from "@/modules/group/schemas";

vi.mock("server-only", () => ({}));

import { validateUpload } from "@/lib/uploads/validate";

describe("group chat GIF, video & responsive layout", () => {
  it("mengizinkan pesan grup hanya dengan GIF Giphy tanpa teks", () => {
    const parsed = sendMessageSchema.safeParse({
      groupId: 1,
      content: "",
      imageUrl: "https://media0.giphy.com/media/3o7TKSjRrfIPjeiVyM/200w.gif",
    });
    expect(parsed.success).toBe(true);
  });

  it("mengizinkan pesan grup hanya dengan URL video atau foto tanpa teks", () => {
    const parsed = sendMessageSchema.safeParse({
      groupId: 1,
      content: "   ",
      imageUrl: "https://res.cloudinary.com/demo/video/upload/v1/concordia/groupChat/clip.mp4",
    });
    expect(parsed.success).toBe(true);
  });

  it("menolak pesan grup kosong tanpa media maupun teks", () => {
    const parsed = sendMessageSchema.safeParse({
      groupId: 1,
      content: "   ",
    });
    expect(parsed.success).toBe(false);
  });

  it("folder groupChat mengizinkan unggahan gambar dan video", async () => {
    expect(UPLOAD_FOLDERS.groupChat).toEqual(["image", "video"]);

    const mp4Bytes = new Uint8Array(16);
    mp4Bytes.set([0x00, 0x00, 0x00, 0x18], 0);
    mp4Bytes.set(Buffer.from("ftypisom", "ascii"), 4);
    const mp4File = new File([mp4Bytes], "clip.mp4", { type: "video/mp4" });

    const checked = await validateUpload(mp4File, UPLOAD_FOLDERS.groupChat);
    expect(checked.ok).toBe(true);
    if (checked.ok) {
      expect(checked.kind).toBe("video");
      expect(checked.mime).toBe("video/mp4");
    }

    const pdfFile = new File([Buffer.from("%PDF-1.4\n", "ascii")], "doc.pdf", {
      type: "application/pdf",
    });
    const rejected = await validateUpload(pdfFile, UPLOAD_FOLDERS.groupChat);
    expect(rejected.ok).toBe(false);
  });

  it("group-chat mendukung kirim GIF langsung, media tanpa crop, dan reply WhatsApp-style", () => {
    const chatSource = readFileSync(
      resolve(process.cwd(), "src/components/group/group-chat.tsx"),
      "utf8",
    );
    const menuSource = readFileSync(
      resolve(process.cwd(), "src/components/group/message-context-menu.tsx"),
      "utf8",
    );
    const groupCss = readFileSync(
      resolve(process.cwd(), "src/components/group/group.module.css"),
      "utf8",
    );

    const actionsSource = readFileSync(
      resolve(process.cwd(), "src/modules/group/actions.ts"),
      "utf8",
    );

    expect(chatSource).toContain("/api/giphy");
    expect(chatSource).toContain("UPLOAD_RULES.image.mimes");
    expect(chatSource).toContain("UPLOAD_RULES.video.mimes");
    expect(chatSource).toContain("Foto");
    expect(chatSource).toContain("Video");
    expect(chatSource).toContain("<video");
    expect(chatSource).not.toContain("selectedGif");
    expect(chatSource).toContain("replyComposerBar");
    expect(chatSource).toContain("replyQuote");
    expect(chatSource).toContain("isGifUrl(msg.imageUrl)");
    expect(chatSource).toContain("editingTarget");
    expect(chatSource).not.toContain("editForm");
    expect(chatSource).toContain("30 * 60 * 1000");
    expect(actionsSource).toContain("30 * 60 * 1000");
    expect(menuSource).toContain("Balas Chat");
    expect(groupCss).toContain("width: auto; max-width: 100%; height: auto; max-height: 280px");
    expect(groupCss).toContain("object-fit: contain");
  });

  it("mobile-shell menjaga chat group tetap muat di layar saat sidebar diperluas", () => {
    const shellTsx = readFileSync(
      resolve(process.cwd(), "src/components/mobile/mobile-shell.tsx"),
      "utf8",
    );
    const shellCss = readFileSync(
      resolve(process.cwd(), "src/components/mobile/mobile-shell.module.css"),
      "utf8",
    );
    expect(shellTsx).toContain("isGroupChatRoute");
    expect(shellTsx).toContain("styles.chatStage");
    expect(shellCss).toContain(".chatStage");
    expect(shellCss).toContain("grid-template-rows: minmax(0, 1fr);");
    expect(shellCss).toContain("overflow-y: auto;");
    expect(UPLOAD_RULES.video.maxBytes).toBe(50 * 1024 * 1024);
  });
});
