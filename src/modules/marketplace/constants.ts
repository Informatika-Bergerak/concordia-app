import { UPLOAD_RULES } from "../../lib/uploads/config";
import type { ListingAvailability, ListingCategory, ListingCondition } from "./types";

export const CATEGORY_LABELS: Record<ListingCategory, string> = {
  BOOKS: "Buku & Alat Kuliah",
  ELECTRONICS: "Elektronik",
  FASHION: "Fashion",
  VEHICLES: "Kendaraan",
  BOARDING_HOUSE: "Kos & Hunian",
  SERVICES: "Jasa",
  FOOD: "Makanan & Minuman",
  OTHER: "Lainnya",
};

/** Batas teks kategori yang diisi penjual saat memilih "Lainnya". */
export const MIN_CATEGORY_OTHER_LENGTH = 2;
export const MAX_CATEGORY_OTHER_LENGTH = 60;

/** Nama kategori untuk ditampilkan; "Lainnya" memuat teks yang diisi penjual bila ada. */
export function categoryDisplayLabel(category: ListingCategory, other?: string | null): string {
  const label = CATEGORY_LABELS[category];
  const text = category === "OTHER" ? other?.trim() : "";
  return text ? `${label}: ${text}` : label;
}

export const CONDITION_LABELS: Record<ListingCondition, string> = {
  NEW: "Baru",
  USED: "Bekas",
};

export const AVAILABILITY_LABELS: Record<ListingAvailability, string> = {
  AVAILABLE: "Stok Tersedia",
  LIMITED: "Stok Terbatas",
  SOLD: "Terjual",
};

export const CATEGORY_OPTIONS = (Object.keys(CATEGORY_LABELS) as ListingCategory[]).map((value) => ({
  value,
  label: CATEGORY_LABELS[value],
}));

export const CONDITION_OPTIONS = (Object.keys(CONDITION_LABELS) as ListingCondition[]).map((value) => ({
  value,
  label: CONDITION_LABELS[value],
}));

export const AVAILABILITY_OPTIONS = (Object.keys(AVAILABILITY_LABELS) as ListingAvailability[]).map((value) => ({
  value,
  label: AVAILABILITY_LABELS[value],
}));

export const MAX_PRICE = 100_000_000_000;
// Aturan foto mengikuti aturan unggahan gambar di lib/uploads/config (satu sumber kebenaran),
// sehingga form dan /api/upload selalu sepakat soal jenis dan ukuran yang diterima.
export const MAX_PHOTO_BYTES = UPLOAD_RULES.image.maxBytes;
export const ALLOWED_PHOTO_TYPES: readonly string[] = UPLOAD_RULES.image.mimes;

export const MAX_COMMENT_LENGTH = 500;
export const MAX_MESSAGE_LENGTH = 1000;
/** Jumlah tawaran per halaman di beranda Marketplace; tombol "Muat lebih banyak" menambah sebesar ini. */
export const LISTING_PAGE_SIZE = 24;
export const MAX_LISTING_LIMIT = 240;

/** Jumlah foto maksimal per tawaran; foto pertama menjadi sampul. */
export const MAX_LISTING_PHOTOS = 10;

/** Riwayat tawaran yang dilihat disimpan paling banyak sejumlah ini per pengguna (yang terlama dibuang). */
export const MAX_RECENT_VIEWS = 100;
