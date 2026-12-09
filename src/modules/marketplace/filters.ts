import { CATEGORY_OPTIONS, CONDITION_OPTIONS, LISTING_PAGE_SIZE, MAX_LISTING_LIMIT, MAX_PRICE } from "./constants";
import type { ListingCategory, ListingCondition } from "./types";

// Parameter pencarian beranda Marketplace (?q=&kategori=&kondisi=&min=&max=&limit=). Fungsi murni,
// dipakai server (query) dan klien (membentuk alamat), sehingga keduanya selalu sepakat.

export type ListingFilters = {
  q: string;
  category: ListingCategory | null;
  condition: ListingCondition | null;
  min: number | null;
  max: number | null;
  limit: number;
  /** Hanya berlaku untuk admin (server mengabaikannya untuk peran lain): tampilkan yang disembunyikan admin. */
  hidden: boolean;
};

type RawParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

function digits(value: string | undefined): number | null {
  if (!value || !/^\d{1,12}$/.test(value)) return null;
  const n = Number(value);
  return n > MAX_PRICE ? MAX_PRICE : n;
}

export function parseListingFilters(params: RawParams): ListingFilters {
  const category = first(params.kategori);
  const condition = first(params.kondisi);
  const limit = Number(first(params.limit));
  return {
    q: (first(params.q) ?? "").trim().slice(0, 100),
    category: CATEGORY_OPTIONS.find((o) => o.value === category)?.value ?? null,
    condition: CONDITION_OPTIONS.find((o) => o.value === condition)?.value ?? null,
    min: digits(first(params.min)),
    max: digits(first(params.max)),
    hidden: first(params.tampil) === "disembunyikan",
    limit: Number.isInteger(limit) && limit > 0 ? Math.min(limit, MAX_LISTING_LIMIT) : LISTING_PAGE_SIZE,
  };
}

/** Membentuk query string dari filter; nilai bawaan tidak ikut ditulis agar alamat tetap bersih. */
export function buildListingSearch(filters: Partial<ListingFilters>): string {
  const params = new URLSearchParams();
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  if (filters.category) params.set("kategori", filters.category);
  if (filters.condition) params.set("kondisi", filters.condition);
  if (filters.min !== null && filters.min !== undefined) params.set("min", String(filters.min));
  if (filters.max !== null && filters.max !== undefined) params.set("max", String(filters.max));
  if (filters.hidden) params.set("tampil", "disembunyikan");
  if (filters.limit && filters.limit > LISTING_PAGE_SIZE) params.set("limit", String(filters.limit));
  const text = params.toString();
  return text ? `?${text}` : "";
}

export function hasActiveFilters(filters: ListingFilters): boolean {
  return filters.q !== "" || filters.category !== null || filters.condition !== null || filters.min !== null || filters.max !== null || filters.hidden;
}
