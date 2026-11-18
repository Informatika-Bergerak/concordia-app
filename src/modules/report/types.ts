export type ReportStatus = "UNVERIFIED" | "VERIFIED" | "REJECTED" | "IN_PROGRESS" | "RESOLVED";

export type ReportCategory =
  | "FASILITAS"
  | "KEBERSIHAN"
  | "KEAMANAN"
  | "KEHILANGAN"
  | "KEBIJAKAN"
  | "LAINNYA"
  | "LAPORAN_GRUP"
<<<<<<< HEAD
  | "LAPORAN_EVENT";
=======
  | "KONTEN_FORUM";
>>>>>>> 2a3da76 (feat: tambah komponen edit report postingan)

/**
 * PUBLIC    : terlihat semua pengguna, identitas pelapor ditampilkan
 * ANONYMOUS : terlihat semua pengguna, identitas pelapor disembunyikan
 * PRIVATE   : hanya terlihat oleh pelapor dan petugas
 */
export type ReportVisibility = "PUBLIC" | "ANONYMOUS" | "PRIVATE";

export type ReportHistoryEntry = {
  fromStatus: ReportStatus | null;
  toStatus: ReportStatus;
  note: string | null;
  /** ISO datetime */
  createdAt: string;
};

export type ReportItem = {
  id: string;
  /** Alamat halaman laporan. Opsional karena beberapa pemanggil membuat ReportItem sendiri. */
  slug?: string;
  title: string;
  description: string;
  location: string;
  category: ReportCategory;
  groupId?: number | null;
  groupName?: string | null;
  status: ReportStatus;
  visibility: ReportVisibility;
  /** ISO date (yyyy-mm-dd) kejadian terjadi atau terlihat */
  occurredAt: string;
  coverImage: string | null;
  /** Nama pelapor. Tidak ditampilkan bila visibility = ANONYMOUS */
  authorName: string | null;
  /** true bila laporan dibuat oleh pengguna yang sedang login */
  isMine: boolean;
  supportCount: number;
  /** true bila pengguna yang sedang login sudah mendukung laporan ini */
  supportedByMe?: boolean;
};

export type ReportDetail = ReportItem & {
  photos: string[];
  /** Alasan penolakan; hanya diisi untuk pelapor dan admin */
  rejectionReason: string | null;
  /** Riwayat status; hanya diisi untuk pelapor dan admin */
  history: ReportHistoryEntry[];
};

/**
 * Tampilan untuk admin (satu-satunya peran yang memverifikasi laporan). Identitas pelapor
 * selalu terlihat, termasuk untuk laporan Anonymous, agar dapat ditindaklanjuti.
 */
export type AdminReportItem = ReportItem & {
  forumPostId: number | null;
  forumPostText: string | null;
  forumPostAuthorName: string | null;
  authorName: string;
  authorUsername: string;
  /** Pelapor berstatus dosen; laporan seperti ini disorot di panel admin */
  fromLecturer: boolean;
  /** Pelapor berperan moderator; laporan seperti ini juga disorot di panel admin */
  fromModerator: boolean;
  createdAt: string;
  rejectionReason: string | null;
};
