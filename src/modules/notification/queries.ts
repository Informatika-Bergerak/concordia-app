import "server-only";

import type { Role } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { STATUS_LABELS } from "@/modules/report/constants";
import type { NotificationItem } from "./types";

export async function getNotifications(userId: number, role: Role): Promise<NotificationItem[]> {
  const [notifications, reportNotifications] = await Promise.all([
    prisma.notification.findMany({
      where: { recipientId: userId, kind: { not: "chat.message" } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
    }),
    prisma.reportStatusNotification.findMany({
      where: { recipientId: userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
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
    }),
  ]);

  const generic: NotificationItem[] = notifications.map((item) => ({ ...item, source: "notification", createdAt: item.createdAt.toISOString() }));
  const reports: NotificationItem[] = reportNotifications.map((item) => {
    const report = item.statusHistory.report;
    const canOpen = role === "ADMIN" || report.authorId === userId || report.visibility !== "PRIVATE" || (role === "MODERATOR" && report.category === "KONTEN_FORUM");
    return {
      id: item.id,
      source: "report",
      kind: "report.status",
      title: canOpen ? report.title : "Laporan baru",
      body: item.statusHistory.fromStatus === null
        ? "Laporan baru telah diterima dan menunggu verifikasi."
        : `Status laporan berubah dari ${STATUS_LABELS[item.statusHistory.fromStatus]} menjadi ${STATUS_LABELS[item.statusHistory.toStatus]}.`,
      href: item.statusHistory.fromStatus === null
        ? role === "ADMIN" ? "/admin/laporan?status=UNVERIFIED" : canOpen ? `/laporan/${report.slug}` : null
        : canOpen ? `/laporan/${report.slug}` : null,
      isRead: item.isRead,
      createdAt: item.createdAt.toISOString(),
    };
  });

  return [...generic, ...reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100);
}

export async function getUnreadNotificationCount(userId: number): Promise<number> {
  const [notifications, reports] = await Promise.all([
    prisma.notification.count({ where: { recipientId: userId, isRead: false, kind: { not: "chat.message" } } }),
    prisma.reportStatusNotification.count({ where: { recipientId: userId, isRead: false } }),
  ]);
  return notifications + reports;
}
