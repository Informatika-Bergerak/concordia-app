import { afterEach, describe, expect, it, vi } from "vitest";
import { UPLOAD_FOLDERS, UPLOAD_RULES } from "@/lib/uploads/config";
import { createCommentSchema, editCommentSchema } from "@/modules/forum/schemas";

const { getCurrentUserMock } = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guards", () => ({
  getCurrentUser: getCurrentUserMock,
}));

import { validateUpload } from "@/lib/uploads/validate";
import { GET as getGiphyGifs } from "@/app/api/giphy/route";

describe("forum comment GIF schema & Giphy integration", () => {
  const validUploadedGif = {
    url: "https://res.cloudinary.com/demo/image/upload/v1/concordia/forumComments/abc-123.gif",
    publicId: "concordia/forumComments/abc-123",
    format: "gif",
    bytes: 120_000,
    width: 320,
    height: 240,
  };

  const validGiphyGif = {
    provider: "giphy" as const,
    id: "3o7TKSjRrfIPjeiVyM",
    url: "https://media0.giphy.com/media/3o7TKSjRrfIPjeiVyM/200w.gif",
    title: "Happy Dance GIF",
    width: 200,
    height: 150,
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    getCurrentUserMock.mockReset();
  });

  it("mengizinkan komentar hanya dengan GIF Giphy tanpa teks", () => {
    const parsed = createCommentSchema.safeParse({
      postId: 1,
      text: "   ",
      gif: validGiphyGif,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.text).toBe("");
      expect(parsed.data.gif?.url).toBe(validGiphyGif.url);
    }
  });

  it("mengizinkan komentar dengan teks dan GIF sekaligus", () => {
    const parsed = createCommentSchema.safeParse({
      postId: 1,
      text: "Mantap!",
      gif: validGiphyGif,
    });
    expect(parsed.success).toBe(true);
  });

  it("menolak URL GIF Giphy dari domain selain giphy.com", () => {
    const parsed = createCommentSchema.safeParse({
      postId: 1,
      text: "",
      gif: {
        provider: "giphy",
        id: "bad-id",
        url: "https://evil.example.com/fake.gif",
      },
    });
    expect(parsed.success).toBe(false);
  });

  it("tetap mendukung GIF unggahan folder forumComments yang valid", () => {
    const parsed = createCommentSchema.safeParse({
      postId: 1,
      text: "",
      gif: validUploadedGif,
    });
    expect(parsed.success).toBe(true);
  });

  it("menolak komentar yang tidak memiliki teks maupun GIF", () => {
    const parsed = createCommentSchema.safeParse({
      postId: 1,
      text: "   ",
      gif: null,
    });
    expect(parsed.success).toBe(false);
  });

  it("menolak GIF dengan publicId di luar folder forumComments", () => {
    const parsed = createCommentSchema.safeParse({
      postId: 1,
      text: "",
      gif: {
        url: "https://res.cloudinary.com/demo/image/upload/v1/concordia/forum/abc-123.gif",
        publicId: "concordia/forum/abc-123",
      },
    });
    expect(parsed.success).toBe(false);
  });

  it("mengizinkan editCommentSchema memproses teks kosong untuk komentar ber-GIF", () => {
    const parsed = editCommentSchema.safeParse({
      commentId: 10,
      text: "   ",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.text).toBe("");
    }
  });

  it("validateUpload menerima GIF89a dan menolak PNG untuk folder forumComments", async () => {
    const gifHeader = Buffer.from("GIF89a\x01\x00\x01\x00\x00\x00\x00;", "ascii");
    const gifFile = new File([gifHeader], "reaction.gif", { type: "image/gif" });
    const okResult = await validateUpload(gifFile, UPLOAD_FOLDERS.forumComments);
    expect(okResult.ok).toBe(true);
    if (okResult.ok) {
      expect(okResult.mime).toBe("image/gif");
      expect(okResult.kind).toBe("gif");
    }

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const fakeGifFile = new File([pngHeader], "fake.gif", { type: "image/gif" });
    const badResult = await validateUpload(fakeGifFile, UPLOAD_FOLDERS.forumComments);
    expect(badResult.ok).toBe(false);
    if (!badResult.ok) {
      expect(badResult.status).toBe(415);
    }
  });

  it("GET /api/giphy menolak pengguna yang belum login", async () => {
    getCurrentUserMock.mockResolvedValue(null);
    const response = await getGiphyGifs(new Request("http://localhost/api/giphy"));
    expect(response.status).toBe(401);
  });

  it("GET /api/giphy mengembalikan 503 bila GIPHY_API_KEY belum diset", async () => {
    getCurrentUserMock.mockResolvedValue({ id: 1 });
    vi.stubEnv("GIPHY_API_KEY", "");
    const response = await getGiphyGifs(new Request("http://localhost/api/giphy"));
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.missingKey).toBe(true);
  });

  it("GET /api/giphy memetakan hasil pencarian Giphy dengan aman", async () => {
    getCurrentUserMock.mockResolvedValue({ id: 1 });
    vi.stubEnv("GIPHY_API_KEY", "test-key");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            id: "gif-1",
            title: "Thumbs Up",
            images: {
              fixed_width: { url: "https://media1.giphy.com/media/gif-1/200w.gif", width: "200", height: "150" },
              fixed_width_small: { url: "https://media1.giphy.com/media/gif-1/100w.gif", width: "100", height: "75" },
            },
          },
          {
            id: "bad-host",
            title: "Bad",
            images: {
              fixed_width: { url: "https://not-giphy.example.com/1.gif", width: "200", height: "150" },
            },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await getGiphyGifs(new Request("http://localhost/api/giphy?q=mantap"));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.gifs).toEqual([
      {
        id: "gif-1",
        title: "Thumbs Up",
        previewUrl: "https://media1.giphy.com/media/gif-1/100w.gif",
        url: "https://media1.giphy.com/media/gif-1/200w.gif",
        width: 200,
        height: 150,
      },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("https://api.giphy.com/v1/gifs/search?");
    expect(String(fetchMock.mock.calls[0][0])).toContain("q=mantap");
  });
});
