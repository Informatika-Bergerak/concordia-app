import type { ListingAvailability } from "./types";

/** Angka nyata seumur tawaran (bukan per periode): kunjungan, tawaran langsung, dan jumlah simpan. */
export type InsightStats = {
  views: number;
  directOffers: number;
  saved: number;
};

export type SellerStats = {
  /** Percakapan yang pesan terakhirnya dari pembeli (belum dijawab penjual). */
  pendingChats: number;
  totalSales: number;
  activeCount: number;
  soldCount: number;
  inactiveCount: number;
};

export type SellerListing = {
  id: number;
  slug: string;
  title: string;
  price: number;
  photoUrl: string | null;
  availability: ListingAvailability;
  postedAt: string;
  views: number;
  active: boolean;
  /** Disembunyikan admin: penjual tidak dapat mengaktifkannya kembali. */
  hiddenByAdmin?: boolean;
};
