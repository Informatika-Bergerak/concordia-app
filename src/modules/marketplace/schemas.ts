import { z } from "zod";
import {
  AVAILABILITY_OPTIONS,
  CATEGORY_OPTIONS,
  CONDITION_OPTIONS,
  MAX_CATEGORY_OTHER_LENGTH,
  MAX_COMMENT_LENGTH,
  MAX_LISTING_PHOTOS,
  MAX_MESSAGE_LENGTH,
  MAX_PHOTO_BYTES,
  MAX_PRICE,
  MIN_CATEGORY_OTHER_LENGTH,
} from "./constants";
import type { ListingAvailability, ListingCategory, ListingCondition } from "./types";

// Validasi sisi server untuk tawaran. Aturan dan pesannya sengaja sama dengan
// `validateListingForm` (sisi klien) agar pengguna tidak melihat pesan yang berbeda.

const asTuple = <T extends string>(values: T[]) => values as [T, ...T[]];
const CATEGORY_VALUES = asTuple<ListingCategory>(CATEGORY_OPTIONS.map((o) => o.value));
const CONDITION_VALUES = asTuple<ListingCondition>(CONDITION_OPTIONS.map((o) => o.value));
const AVAILABILITY_VALUES = asTuple<ListingAvailability>(AVAILABILITY_OPTIONS.map((o) => o.value));

// Metadata foto hasil POST /api/upload. Dikirim dari browser, jadi divalidasi ketat agar
// pengguna tidak dapat menautkan berkas milik pihak lain.
export const listingPhotoSchema = z
  .object({
    url: z.string().url().startsWith("https://res.cloudinary.com/"),
    publicId: z.string().regex(/^concordia\/marketplace\/[A-Za-z0-9-]{36}$/, "Foto tidak valid"),
    format: z.enum(["jpg", "jpeg", "png", "webp"]).optional(),
    bytes: z.number().int().positive().max(MAX_PHOTO_BYTES, `Ukuran gambar maksimal ${Math.round(MAX_PHOTO_BYTES / 1024 / 1024)} MB.`).optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
  })
  .refine((p) => p.url.includes(p.publicId), { message: "Foto tidak valid" });

const listingFields = z.object({
  title: z.string().trim().min(3, "Judul minimal 3 karakter.").max(100, "Judul maksimal 100 karakter."),
  price: z
    .number({ message: "Masukkan harga lebih dari 0." })
    .int("Harga harus bilangan bulat.")
    .positive("Masukkan harga lebih dari 0.")
    .max(MAX_PRICE, "Harga terlalu besar."),
  category: z.enum(CATEGORY_VALUES, { message: "Pilih kategori." }),
  // Wajib hanya bila kategori "Lainnya" (lihat requireCategoryOther); untuk kategori lain diabaikan.
  categoryOther: z.string().trim().max(MAX_CATEGORY_OTHER_LENGTH, `Kategori maksimal ${MAX_CATEGORY_OTHER_LENGTH} karakter.`).nullish(),
  condition: z.enum(CONDITION_VALUES, { message: "Pilih kondisi barang." }),
  availability: z.enum(AVAILABILITY_VALUES, { message: "Pilih ketersediaan barang." }),
  // Batas atas dihitung pada teks apa adanya (seperti di form); batas bawah pada teks yang dipangkas.
  description: z
    .string()
    .max(2000, "Keterangan maksimal 2000 karakter.")
    .trim()
    .min(10, "Keterangan minimal 10 karakter."),
  location: z.string().trim().min(2, "Isi lokasi penjualan.").max(120, "Lokasi maksimal 120 karakter."),
  allowCod: z.boolean(),
  allowShipping: z.boolean(),
});

const requirePreference = <T extends { allowCod: boolean; allowShipping: boolean }>(v: T) =>
  v.allowCod || v.allowShipping;
const PREFERENCE_ERROR = { path: ["preference"], message: "Pilih minimal satu preferensi penjualan." };

const requireCategoryOther = <T extends { category: ListingCategory; categoryOther?: string | null }>(v: T) =>
  v.category !== "OTHER" || (v.categoryOther?.trim().length ?? 0) >= MIN_CATEGORY_OTHER_LENGTH;
const CATEGORY_OTHER_ERROR = { path: ["categoryOther"], message: "Sebutkan kategori barang (minimal 2 karakter)." };

// Daftar foto berurutan (indeks 0 = sampul). Satu berkas tidak boleh muncul dua kali.
const photoList = z
  .array(listingPhotoSchema)
  .max(MAX_LISTING_PHOTOS, `Foto maksimal ${MAX_LISTING_PHOTOS}.`)
  .refine((list) => new Set(list.map((p) => p.publicId)).size === list.length, { message: "Foto tidak valid" });

/** Tawaran baru: minimal satu foto (sampul). */
export const createListingInputSchema = listingFields
  .extend({ photos: photoList.min(1, "Unggah minimal 1 foto.") })
  .refine(requirePreference, PREFERENCE_ERROR)
  .refine(requireCategoryOther, CATEGORY_OTHER_ERROR);

/**
 * Ubah tawaran: `photos` tidak dikirim berarti foto tetap; bila dikirim, itulah daftar akhir berurutan
 * (foto lama yang disertakan dipertahankan, yang tidak disertakan dihapus, yang baru ditambahkan).
 */
export const updateListingInputSchema = listingFields
  .extend({ listingId: z.number().int().positive(), photos: photoList.min(1, "Unggah minimal 1 foto.").optional() })
  .refine(requirePreference, PREFERENCE_ERROR)
  .refine(requireCategoryOther, CATEGORY_OTHER_ERROR);

export const setListingActiveSchema = z.object({
  listingId: z.number().int().positive(),
  isActive: z.boolean(),
});

export const deleteListingSchema = z.object({
  listingId: z.number().int().positive(),
});

export const setListingAvailabilitySchema = z.object({
  listingId: z.number().int().positive(),
  availability: z.enum(AVAILABILITY_VALUES),
});

const id = () => z.number().int().positive();

export const setListingSavedSchema = z.object({ listingId: id(), saved: z.boolean() });

export const addCommentSchema = z.object({
  listingId: id(),
  parentId: id().optional(),
  text: z
    .string()
    .max(MAX_COMMENT_LENGTH, `Komentar maksimal ${MAX_COMMENT_LENGTH} karakter.`)
    .trim()
    .min(1, "Tulis komentar terlebih dahulu."),
});

export const deleteCommentSchema = z.object({ commentId: id() });

export const removeRecentViewSchema = z.object({ listingId: id() });

const messageText = z
  .string()
  .max(MAX_MESSAGE_LENGTH, `Pesan maksimal ${MAX_MESSAGE_LENGTH} karakter.`)
  .trim()
  .min(1, "Tulis pesan terlebih dahulu.");

/** Pesan pertama ke penjual; percakapan dibuat bersamaan dengan pesan ini. */
export const startConversationSchema = z.object({ listingId: id(), text: messageText });

export const sendMessageSchema = z
  .object({
    conversationId: id(),
    text: z.string().max(MAX_MESSAGE_LENGTH, `Pesan maksimal ${MAX_MESSAGE_LENGTH} karakter.`).trim().optional().default(""),
    imageUrl: z.string().url("URL media tidak valid").optional(),
  })
  .refine((d) => d.text.length > 0 || Boolean(d.imageUrl), {
    path: ["text"],
    message: "Tulis pesan terlebih dahulu.",
  });
export const setConversationArchivedSchema = z.object({ conversationId: id(), archived: z.boolean() });

export const makeOfferSchema = z.object({
  listingId: id(),
  amount: z
    .number({ message: "Masukkan nominal tawaran lebih dari 0." })
    .int("Nominal harus bilangan bulat.")
    .positive("Masukkan nominal tawaran lebih dari 0.")
    .max(MAX_PRICE, "Nominal tawaran terlalu besar."),
});

export type CreateListingInput = z.infer<typeof createListingInputSchema>;
export type UpdateListingInput = z.infer<typeof updateListingInputSchema>;
