export type ListingCategory =
  | "BOOKS"
  | "ELECTRONICS"
  | "FASHION"
  | "VEHICLES"
  | "BOARDING_HOUSE"
  | "SERVICES"
  | "FOOD"
  | "OTHER";

export type ListingCondition = "NEW" | "USED";

export type ListingAvailability = "AVAILABLE" | "LIMITED" | "SOLD";

export type ListingSummary = {
  id: number;
  slug: string;
  title: string;
  price: number;
  location: string;
  photoUrl: string | null;
  category: ListingCategory;
  condition: ListingCondition;
  availability: ListingAvailability;
  /** Teks kategori yang diisi penjual saat memilih "Lainnya". */
  categoryOther?: string | null;
  /** True bila tawaran ini milik pengguna yang sedang melihat. */
  isOwn?: boolean;
  /** Disembunyikan oleh admin (hanya terisi pada tampilan admin). */
  hiddenByAdmin?: boolean;
};

export type ListingSeller = {
  name: string;
  major: string;
  photo?: string | null;
};

export type ListingDetailItem = { label: string; value: string };

export type ListingDetail = ListingSummary & {
  /** Semua foto berurutan; indeks 0 = sampul (sama dengan photoUrl). */
  photos: string[];
  description: string;
  specs: ListingDetailItem[];
  details: ListingDetailItem[];
  seller: ListingSeller;
  allowCod: boolean;
  allowShipping: boolean;
  postedAt: string;
};

export type ActivityItem = {
  id: number;
  slug: string;
  title: string;
  price: number;
  photoUrl: string | null;
  availability: ListingAvailability;
  /** Contoh: "Ditawarkan" atau "Disimpan". */
  action: string;
  date: string;
};
