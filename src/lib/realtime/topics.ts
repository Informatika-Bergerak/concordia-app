// Nama topik realtime. Modul murni (tanpa server/klien khusus) agar server dan browser memakai
// penulisan yang sama. Topik `user:<id>` bersifat implisit: server selalu mendaftarkannya untuk
// pengguna yang sedang login dan tidak pernah menerimanya dari permintaan browser.

export const MAX_TOPICS = 12;

/** Huruf kecil, angka, dan tanda hubung (bentuk slug tawaran dan laporan). */
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,119}$/;

export const topics = {
  /** Semua perubahan tawaran Marketplace (beranda). */
  marketplace: "marketplace",
  listing: (slug: string) => `listing:${slug}`,
  /** Daftar laporan publik (/laporan). Tidak pernah dipakai untuk laporan Private. */
  reports: "reports",
  report: (slug: string) => `report:${slug}`,
  /** Antrean laporan untuk admin. */
  reportsAdmin: "reports:admin",
  /** Laporan grup, event, dan konten forum untuk moderator. */
  reportsModerators: "reports:moderators",
  user: (id: number) => `user:${id}`,
} as const;

export type ParsedTopic =
  | { kind: "marketplace" }
  | { kind: "listing"; slug: string }
  | { kind: "reports" }
  | { kind: "report"; slug: string }
  | { kind: "reportsAdmin" }
  | { kind: "reportsModerators" };

/** Menguraikan topik yang boleh diminta browser; null untuk yang tidak dikenal (termasuk `user:*`). */
export function parseTopic(raw: string): ParsedTopic | null {
  if (raw === topics.marketplace) return { kind: "marketplace" };
  if (raw === topics.reports) return { kind: "reports" };
  if (raw === topics.reportsAdmin) return { kind: "reportsAdmin" };
  if (raw === topics.reportsModerators) return { kind: "reportsModerators" };

  const separator = raw.indexOf(":");
  if (separator < 0) return null;
  const prefix = raw.slice(0, separator);
  const slug = raw.slice(separator + 1);
  if (!SLUG_PATTERN.test(slug)) return null;
  if (prefix === "listing") return { kind: "listing", slug };
  if (prefix === "report") return { kind: "report", slug };
  return null;
}
