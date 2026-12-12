import "server-only";

import { prisma } from "@/lib/db";
import type { NotificationItem } from "./types";

export async function getNotifications(userId: number): Promise<NotificationItem[]> {
  const rows = await prisma.notification.findMany({
    where: { recipientId: userId, kind: { not: "chat.message" } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 100,
  });
  return rows.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() }));
}

export async function getUnreadNotificationCount(userId: number): Promise<number> {
  return prisma.notification.count({ where: { recipientId: userId, isRead: false, kind: { not: "chat.message" } } });
}
