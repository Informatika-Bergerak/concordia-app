"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";

const idSchema = z.object({ notificationId: z.number().int().positive(), source: z.enum(["notification", "report"]) });

export async function markNotificationReadAction(input: unknown) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Notifikasi tidak valid" };

  const where = { id: parsed.data.notificationId, recipientId: user.id };
  if (parsed.data.source === "report") {
    const result = await prisma.reportStatusNotification.updateMany({ where: { ...where, isRead: false }, data: { isRead: true } });
    if (result.count === 0 && !(await prisma.reportStatusNotification.findFirst({ where, select: { id: true } }))) {
      return { ok: false as const, error: "Notifikasi tidak ditemukan" };
    }
  } else {
    const result = await prisma.notification.updateMany({ where: { ...where, isRead: false }, data: { isRead: true } });
    if (result.count === 0 && !(await prisma.notification.findFirst({ where, select: { id: true } }))) {
      return { ok: false as const, error: "Notifikasi tidak ditemukan" };
    }
  }
  revalidatePath("/notifikasi");
  return { ok: true as const };
}

export async function markAllNotificationsReadAction() {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  await Promise.all([
    prisma.notification.updateMany({ where: { recipientId: user.id, isRead: false }, data: { isRead: true } }),
    prisma.reportStatusNotification.updateMany({ where: { recipientId: user.id, isRead: false }, data: { isRead: true } }),
  ]);
  revalidatePath("/notifikasi");
  return { ok: true as const };
}
