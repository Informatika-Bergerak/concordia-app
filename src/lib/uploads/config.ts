export type UploadKind = "image" | "gif" | "audio" | "video" | "document";

export const UPLOAD_RULES: Record<
  UploadKind,
  { mimes: readonly string[]; maxBytes: number; label: string }
> = {
  // Batas 4 MB karena platform seperti Vercel membatasi body request ke ~4.5 MB.
  // Naikkan kalau tidak deploy ke platform dengan batas itu.
  image: {
    mimes: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 20 * 1024 * 1024,
    label: "gambar (JPG, PNG, WEBP)",
  },
  gif: {
    mimes: ["image/gif"],
    maxBytes: 4 * 1024 * 1024,
    label: "GIF",
  },
  audio: {
    mimes: ["audio/mpeg", "audio/wav", "audio/ogg", "audio/mp4", "audio/webm"],
    maxBytes: 10 * 1024 * 1024,
    label: "audio (MP3, WAV, OGG, M4A, WEBM)",
  },
  video: {
    mimes: ["video/mp4", "video/webm", "video/quicktime"],
    maxBytes: 50 * 1024 * 1024,
    label: "video (MP4, WEBM, MOV)",
  },
  document: {
    mimes: ["application/pdf"],
    maxBytes: 4 * 1024 * 1024,
    label: "dokumen PDF",
  },
};

// Folder tujuan yang diizinkan dan jenis file yang boleh masuk ke tiap folder.
// Tambah entri baru di sini kalau modul baru butuh upload.
export const UPLOAD_FOLDERS = {
  avatars: ["image"],
  covers: ["image"],
  groups: ["image"],
  groupChat: ["image", "video"],
  directChat: ["image", "video"],
  marketplaceChat: ["image", "video"],
  forum: ["image", "video"],
  forumComments: ["gif"],
  // Foto tawaran Marketplace (cover image). Hanya gambar; hasilnya concordia/marketplace/<uuid>.
  marketplace: ["image"],

  reports: ["image", "document"],
  activities: ["image", "document"],
} as const satisfies Record<string, readonly UploadKind[]>;

export type UploadFolder = keyof typeof UPLOAD_FOLDERS;

// Batas kasar ukuran seluruh request (file + overhead multipart)
export const MAX_REQUEST_BYTES = 52 * 1024 * 1024;