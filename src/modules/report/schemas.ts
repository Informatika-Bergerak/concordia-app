import { z } from "zod";
import { MAX_CATEGORY_OTHER_LENGTH, MIN_CATEGORY_OTHER_LENGTH } from "./constants";

export const reportCategories = [
  "FASILITAS",
  "KEBERSIHAN",
  "KEAMANAN",
  "KEHILANGAN",
  "KEBIJAKAN",
  "LAINNYA",
  "LAPORAN_GRUP",
  "LAPORAN_EVENT",
] as const;

const reportFieldsSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, "Topik minimal 5 karakter")
    .max(100, "Topik maksimal 100 karakter"),
  description: z
    .string()
    .trim()
    .min(10, "Deskripsi minimal 10 karakter")
    .max(1000, "Deskripsi maksimal 1000 karakter"),
  location: z
    .string()
    .trim()
    .min(3, "Lokasi minimal 3 karakter")
    .max(120, "Lokasi maksimal 120 karakter"),
  category: z.enum(reportCategories, { message: "Pilih kategori masalah" }),
  categoryOther: z.string().trim().max(
    MAX_CATEGORY_OTHER_LENGTH,
    `Kategori maksimal ${MAX_CATEGORY_OTHER_LENGTH} karakter`,
  ).optional(),
  occurredAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid")
    .refine((v) => !Number.isNaN(Date.parse(v)), "Tanggal tidak valid")
    .refine((v) => Date.parse(v) <= Date.now(), "Tanggal tidak boleh di masa depan"),
  visibility: z.enum(["PUBLIC", "ANONYMOUS", "PRIVATE"]),
  groupId: z.coerce.number().int().positive().optional(),
  eventId: z.coerce.number().int().positive().optional(),
});

const requireCategoryOther = (value: { category: (typeof reportCategories)[number]; categoryOther?: string }) =>
  value.category !== "LAINNYA" || (value.categoryOther?.trim().length ?? 0) >= MIN_CATEGORY_OTHER_LENGTH;
const CATEGORY_OTHER_ERROR = {
  path: ["categoryOther"],
  message: `Sebutkan kategori masalah (minimal ${MIN_CATEGORY_OTHER_LENGTH} karakter)`,
};

export const createReportSchema = reportFieldsSchema.refine(requireCategoryOther, CATEGORY_OTHER_ERROR);

export type CreateReportInput = z.infer<typeof createReportSchema>;

// Metadata foto hasil POST /api/upload. Dikirim dari browser, jadi divalidasi ketat
// agar pengguna tidak bisa menautkan URL atau berkas milik pihak lain.
export const reportPhotoSchema = z
  .object({
    url: z.string().url().startsWith("https://res.cloudinary.com/"),
    publicId: z.string().regex(/^concordia\/reports\/[A-Za-z0-9-]{36}$/, "Foto tidak valid"),
    format: z.string().max(10).optional(),
    bytes: z.number().int().positive().max(4 * 1024 * 1024).optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
  })
  .refine((p) => p.url.includes(p.publicId), { message: "Foto tidak valid" });

export const createReportInputSchema = reportFieldsSchema
  .extend({ photo: reportPhotoSchema.nullish() })
  .refine(requireCategoryOther, CATEGORY_OTHER_ERROR);

export type CreateReportActionInput = z.infer<typeof createReportInputSchema>;

export const updateReportStatusSchema = z
  .object({
    reportId: z.number().int().positive(),
    status: z.enum(["UNVERIFIED", "VERIFIED", "IN_PROGRESS", "RESOLVED", "REJECTED", "CLOSED"]),
    note: z.string().trim().max(500, "Alasan maksimal 500 karakter").optional(),
  })
  .refine((v) => v.status !== "REJECTED" || (v.note && v.note.length >= 5), {
    path: ["note"],
    message: "Alasan penolakan wajib diisi (minimal 5 karakter)",
  });

export const markReportStatusNotificationReadSchema = z.object({
  notificationId: z.number().int().positive(),
});

export const supportReportSchema = z.object({
  reportId: z.number().int().positive(),
});

export const forumPostReportSchema = z.object({
  postId: z.number().int().positive(),
  reason: z.enum([
    "Konten tidak pantas",
    "Spam atau promosi berlebihan",
    "Penipuan",
    "Pelecehan atau perundungan",
    "Informasi menyesatkan",
    "Pelanggaran lainnya",
  ]),
  details: z.string().trim().max(1000, "Keterangan maksimal 1000 karakter").optional(),
});

// Mengubah laporan. `photo`: tidak dikirim = foto tetap, null = hapus foto, objek = ganti foto.
export const updateReportInputSchema = reportFieldsSchema
  .extend({
    photo: reportPhotoSchema.nullish(),
    reportId: z.number().int().positive(),
  })
  .refine(requireCategoryOther, CATEGORY_OTHER_ERROR);
