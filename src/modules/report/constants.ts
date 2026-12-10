import type { ReportCategory, ReportStatus, ReportVisibility } from "./types";

export const CATEGORY_LABELS: Record<ReportCategory, string> = {
  FASILITAS: "Fasilitas Kampus",
  KEBERSIHAN: "Kebersihan",
  KEAMANAN: "Keamanan",
  KEHILANGAN: "Kehilangan Barang",
  KEBIJAKAN: "Melanggar Kebijakan",
  LAINNYA: "Lainnya",
  LAPORAN_GRUP: "Laporan Grup",
  LAPORAN_EVENT: "Laporan Event",
  KONTEN_FORUM: "Konten Forum",
};

// Label mengikuti desain Figma. Samakan dengan Adrian bila istilah status berubah.
export const STATUS_LABELS: Record<ReportStatus, string> = {
  UNVERIFIED: "Belum Terverifikasi",
  VERIFIED: "Terverifikasi",
  IN_PROGRESS: "Diproses",
  RESOLVED: "Selesai",
  REJECTED: "Gagal Terverifikasi",
  CLOSED: "Ditutup",
};

/** Urutan tahap penanganan laporan yang berhasil diverifikasi (untuk indikator progres). */
export const STATUS_FLOW: ReportStatus[] = ["UNVERIFIED", "VERIFIED", "IN_PROGRESS", "RESOLVED"];

export const CATEGORY_OPTIONS = Object.entries(CATEGORY_LABELS) as [
  ReportCategory,
  string,
][];

export const REPORT_PROBLEM_CATEGORY_OPTIONS = CATEGORY_OPTIONS.filter(
  ([value]) => value !== "LAPORAN_GRUP" && value !== "LAPORAN_EVENT" && value !== "KONTEN_FORUM",
);

export const MIN_CATEGORY_OTHER_LENGTH = 2;
export const MAX_CATEGORY_OTHER_LENGTH = 60;

export function categoryDisplayLabel(category: ReportCategory, other?: string | null): string {
  const text = category === "LAINNYA" ? other?.trim() : "";
  return text ? `${CATEGORY_LABELS[category]}: ${text}` : CATEGORY_LABELS[category];
}

export const STATUS_OPTIONS = Object.entries(STATUS_LABELS) as [ReportStatus, string][];

export const VISIBILITY_LABELS: Record<ReportVisibility, string> = {
  PUBLIC: "Public",
  ANONYMOUS: "Anonymous",
  PRIVATE: "Private",
};

export const VISIBILITY_HINTS: Record<ReportVisibility, string> = {
  PUBLIC: "Laporan dan nama kamu terlihat oleh pengguna lain.",
  ANONYMOUS: "Laporan terlihat oleh pengguna lain, tetapi nama kamu disembunyikan.",
  PRIVATE: "Hanya kamu dan petugas kampus yang dapat melihat laporan ini.",
};

export const VISIBILITY_OPTIONS = Object.entries(VISIBILITY_LABELS) as [
  ReportVisibility,
  string,
][];
