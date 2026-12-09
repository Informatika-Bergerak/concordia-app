import {
  ALLOWED_PHOTO_TYPES,
  MAX_CATEGORY_OTHER_LENGTH,
  MAX_LISTING_PHOTOS,
  MAX_PHOTO_BYTES,
  MAX_PRICE,
  MIN_CATEGORY_OTHER_LENGTH,
} from "./constants";
import { parseDigits } from "./format";
import type { ListingAvailability, ListingCategory, ListingCondition } from "./types";

export type ListingFormValues = {
  title: string;
  price: string;
  category: ListingCategory | "";
  /** Teks kategori; hanya dipakai (dan wajib) bila kategori "Lainnya". */
  categoryOther?: string;
  condition: ListingCondition | "";
  availability: ListingAvailability | "";
  description: string;
  location: string;
  allowCod: boolean;
  allowShipping: boolean;
};

export type ListingFormErrors = Partial<Record<keyof ListingFormValues | "photo" | "preference", string>>;

export type PhotoInfo = { type: string; size: number };

/** Validasi sisi klien; validasi server tetap wajib saat backend Marketplace dibuat. */
export function validateListingForm(
  values: ListingFormValues,
  /** Foto baru yang dipilih (belum diunggah). */
  photos: PhotoInfo[],
  /** Jumlah foto lama yang dipertahankan (mode edit). */
  options: { existingCount?: number } = {},
): ListingFormErrors {
  const errors: ListingFormErrors = {};
  const title = values.title.trim();
  const price = parseDigits(values.price);

  if (title.length < 3) errors.title = "Judul minimal 3 karakter.";
  else if (title.length > 100) errors.title = "Judul maksimal 100 karakter.";

  if (price === null || price <= 0) errors.price = "Masukkan harga lebih dari 0.";
  else if (price > MAX_PRICE) errors.price = "Harga terlalu besar.";

  if (!values.category) errors.category = "Pilih kategori.";
  if (values.category === "OTHER") {
    const other = (values.categoryOther ?? "").trim();
    if (other.length < MIN_CATEGORY_OTHER_LENGTH) errors.categoryOther = "Sebutkan kategori barang (minimal 2 karakter).";
    else if (other.length > MAX_CATEGORY_OTHER_LENGTH) errors.categoryOther = `Kategori maksimal ${MAX_CATEGORY_OTHER_LENGTH} karakter.`;
  }
  if (!values.condition) errors.condition = "Pilih kondisi barang.";
  if (!values.availability) errors.availability = "Pilih ketersediaan barang.";

  if (values.description.trim().length < 10) errors.description = "Keterangan minimal 10 karakter.";
  else if (values.description.length > 2000) errors.description = "Keterangan maksimal 2000 karakter.";

  if (values.location.trim().length < 2) errors.location = "Isi lokasi penjualan.";

  if (!values.allowCod && !values.allowShipping) errors.preference = "Pilih minimal satu preferensi penjualan.";

  const total = photos.length + (options.existingCount ?? 0);
  if (total === 0) errors.photo = "Unggah minimal 1 foto.";
  else if (total > MAX_LISTING_PHOTOS) errors.photo = `Foto maksimal ${MAX_LISTING_PHOTOS}.`;
  else if (photos.some((p) => !ALLOWED_PHOTO_TYPES.includes(p.type))) errors.photo = "Format gambar harus JPG, PNG, atau WebP.";
  else if (photos.some((p) => p.size > MAX_PHOTO_BYTES)) errors.photo = `Ukuran gambar maksimal ${Math.round(MAX_PHOTO_BYTES / 1024 / 1024)} MB.`;

  return errors;
}
