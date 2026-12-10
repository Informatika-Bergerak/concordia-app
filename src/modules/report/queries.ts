import "server-only";
import { getCurrentUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import {
  canViewReport,
  toAdminReportItem,
  toReportDetail,
  toReportItem,
} from "./rules";
import type {
  AdminReportItem,
  ReportDetail,
  ReportItem,
  ReportStatus,
  ReportStatusNotificationItem,
} from "./types";

const listSelect = {
  id: true,
  slug: true,
  title: true,
  description: true,
  location: true,
  category: true,
  categoryOther: true,
  status: true,
  visibility: true,
  occurredAt: true,
  groupId: true,
  group: { select: { id: true, name: true } },
  authorId: true,
  photos: { select: { url: true }, orderBy: { id: "asc" as const }, take: 1 },
};

// Jumlah dukungan dan apakah pengguna ini sudah mendukung.
const supportSelect = (userId: number) => ({
  _count: { select: { supports: true } },
  supports: { where: { userId }, select: { userId: true } },
});

// Daftar untuk halaman /laporan: laporan milik pengguna sendiri ditambah laporan
// Public dan Anonymous milik orang lain. Laporan Private orang lain tidak diambil.
export async function getReports(): Promise<ReportItem[]> {
  const user = await getCurrentUser();
  if (!user) return [];

  const rows = await prisma.report.findMany({
    where: {
      OR: [{ visibility: { not: "PRIVATE" } }, { authorId: user.id }],
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      ...listSelect,
      author: { select: { name: true } },
      ...supportSelect(user.id),
    },
  });

  return rows.map((row) => toReportItem(row, user.id));
}

// Detail satu laporan. Mengembalikan null bila tidak ada atau tidak boleh dilihat,
// sehingga halaman cukup memanggil notFound() tanpa membocorkan keberadaan laporan Private.
export async function getReportBySlug(slug: string): Promise<ReportDetail | null> {
  const user = await getCurrentUser();
  if (!user) return null;

  const row = await prisma.report.findUnique({
    where: { slug },
    select: {
      ...listSelect,
      rejectionReason: true,
      author: { select: { name: true } },
      photos: { select: { url: true }, orderBy: { id: "asc" } },
      ...supportSelect(user.id),
      history: {
        select: { fromStatus: true, toStatus: true, note: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!row || !canViewReport(user, row)) return null;

  return toReportDetail(row, user);
}

export async function getReportStatusNotifications(
  userId: number,
  viewerRole: "USER" | "MODERATOR" | "ADMIN",
): Promise<ReportStatusNotificationItem[]> {
  const rows = await prisma.reportStatusNotification.findMany({
    where: { recipientId: userId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      isRead: true,
      createdAt: true,
      statusHistory: {
        select: {
          fromStatus: true,
          toStatus: true,
          report: { select: { slug: true, title: true, category: true, visibility: true, authorId: true } },
        },
      },
    },
  });

  return rows.map((row) => {
    const report = row.statusHistory.report;
    const canOpenReport =
      viewerRole === "ADMIN" ||
      report.authorId === userId ||
      report.visibility !== "PRIVATE" ||
      (viewerRole === "MODERATOR" && report.category === "KONTEN_FORUM");

    return {
      id: row.id,
      reportSlug: report.slug,
      reportTitle: canOpenReport ? report.title : "Laporan baru",
      reportCategory: report.category,
      canOpenReport,
      fromStatus: row.statusHistory.fromStatus,
      toStatus: row.statusHistory.toStatus,
      isRead: row.isRead,
      createdAt: row.createdAt.toISOString(),
    };
  });
}

export async function getUnreadReportStatusNotificationCount(userId: number): Promise<number> {
  return prisma.reportStatusNotification.count({
    where: { recipientId: userId, isRead: false },
  });
}

// Mencari slug dari nomor laporan, untuk mengalihkan alamat lama (/laporan/4) ke alamat baru.
// Hanya mengembalikan slug bila laporan itu boleh dilihat pengguna.
export async function getReportSlugById(id: number): Promise<string | null> {
  const user = await getCurrentUser();
  if (!user) return null;

  const row = await prisma.report.findUnique({
    where: { id },
    select: { slug: true, visibility: true, authorId: true },
  });
  if (!row || !canViewReport(user, row)) return null;
  return row.slug;
}

// Daftar untuk panel verifikasi: hanya admin. Semua laporan termasuk Private, dengan
// identitas pelapor dan penanda laporan dari dosen dan moderator.
export async function getForumPostReports(): Promise<AdminReportItem[]> {
  const user = await getCurrentUser();
  if (!user || (user.role !== "MODERATOR" && user.role !== "ADMIN")) return [];

  const rows = await prisma.report.findMany({
    where: { category: "KONTEN_FORUM" },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      ...listSelect,
      rejectionReason: true,
      createdAt: true,
      forumPostId: true,
      forumPost: { select: { text: true, author: { select: { name: true, nickname: true } } } },
      author: { select: { name: true, username: true, userType: true, role: true } },
      _count: { select: { supports: true } },
    },
  });

  return rows.map((row) => toAdminReportItem(row, user.id));
}

export async function getAdminReports(
  status?: ReportStatus,
  sort: "newest" | "support" = "newest",
): Promise<AdminReportItem[]> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return [];

  const rows = await prisma.report.findMany({
    where: status ? { status } : undefined,
    orderBy:
      sort === "support"
        ? [{ supports: { _count: "desc" } }, { createdAt: "desc" }]
        : [{ createdAt: "desc" }],
    take: 200,
    select: {
      ...listSelect,
      rejectionReason: true,
      createdAt: true,
      forumPostId: true,
      forumPost: { select: { text: true, author: { select: { name: true, nickname: true } } } },
      author: { select: { name: true, username: true, userType: true, role: true } },
      _count: { select: { supports: true } },
    },
  });

  return rows.map((row) => toAdminReportItem(row, user.id));
}
