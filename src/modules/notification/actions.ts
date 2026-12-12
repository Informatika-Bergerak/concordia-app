"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";

const idSchema = z.object({ notificationId: z.number().int().positive() });

export async function markNotificationReadAction(input: unknown) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Notifikasi tidak valid" };

  const result = await prisma.notification.updateMany({
    where: { id: parsed.data.notificationId, recipientId: user.id, isRead: false },
    data: { isRead: true },
  });
  if (result.count === 0) {
    const exists = await prisma.notification.findFirst({ where: { id: parsed.data.notificationId, recipientId: user.id }, select: { id: true } });
    if (!exists) return { ok: false as const, error: "Notifikasi tidak ditemukan" };
  }
  revalidatePath("/notifikasi");
  return { ok: true as const };
}

export async function markAllNotificationsReadAction() {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  await prisma.notification.updateMany({ where: { recipientId: user.id, isRead: false }, data: { isRead: true } });
  revalidatePath("/notifikasi");
  return { ok: true as const };
}
