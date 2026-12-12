"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { createNotification } from "@/modules/notification/service";
import { publish } from "@/lib/realtime/hub";
import { topics } from "@/lib/realtime/topics";

export type FriendActionResult = { ok: true } | { ok: false; error: string };

const userIdSchema = z.object({ userId: z.coerce.number().int().positive() });
const requestSchema = z.object({ requestId: z.coerce.number().int().positive() });

function refreshFriends(targetUserId?: number) {
  revalidatePath("/search");
  revalidatePath("/teman");
  revalidatePath("/profil");
  if (targetUserId) revalidatePath(`/profil/${targetUserId}`);
}

export async function sendFriendRequestAction(input: unknown): Promise<FriendActionResult> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = userIdSchema.safeParse(input);
  if (!parsed.success || parsed.data.userId === user.id) return { ok: false, error: "Pengguna tidak valid" };

  const target = await prisma.user.findFirst({ where: { id: parsed.data.userId, isActive: true }, select: { id: true } });
  if (!target) return { ok: false, error: "Pengguna tidak ditemukan" };

  const existing = await prisma.friendRequest.findFirst({
    where: {
      OR: [
        { requesterId: user.id, recipientId: target.id },
        { requesterId: target.id, recipientId: user.id },
      ],
    },
    select: { id: true, requesterId: true, recipientId: true, status: true },
  });

  if (existing?.status === "ACCEPTED") return { ok: false, error: "Kalian sudah berteman" };
  if (existing?.status === "PENDING") return { ok: false, error: "Permintaan pertemanan sudah ada" };

  try {
    if (existing) {
      await prisma.friendRequest.update({
        where: { id: existing.id },
        data: { requesterId: user.id, recipientId: target.id, status: "PENDING" },
      });
    } else {
      await prisma.friendRequest.create({ data: { requesterId: user.id, recipientId: target.id } });
    }
  } catch (error) {
    console.error("[friends] Gagal mengirim permintaan:", (error as Error).message);
    return { ok: false, error: "Gagal mengirim permintaan, coba lagi" };
  }

  refreshFriends(target.id);
  await createNotification({
    recipientId: target.id,
    kind: "friend.request",
    title: "Permintaan pertemanan baru",
    body: `${user.name} mengirim permintaan pertemanan kepada Anda.`,
    href: "/teman",
  });
  publish([topics.user(target.id), topics.user(user.id)], "friend.request");
  return { ok: true };
}

export async function respondFriendRequestAction(input: unknown, accept: boolean): Promise<FriendActionResult> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Permintaan tidak valid" };

  const request = await prisma.friendRequest.findFirst({
    where: { id: parsed.data.requestId, recipientId: user.id, status: "PENDING" },
    select: { id: true, requesterId: true },
  });
  if (!request) return { ok: false, error: "Permintaan tidak ditemukan" };

  await prisma.friendRequest.update({
    where: { id: request.id },
    data: { status: accept ? "ACCEPTED" : "REJECTED" },
  });
  refreshFriends(request.requesterId);
  if (accept) {
    await createNotification({
      recipientId: request.requesterId,
      kind: "friend.accepted",
      title: "Permintaan pertemanan diterima",
      body: `${user.name} menerima permintaan pertemanan Anda.`,
      href: "/teman",
    });
  }
  publish([topics.user(request.requesterId), topics.user(user.id)], "friend.request");
  return { ok: true };
}

export async function acceptFriendRequestAction(input: unknown) {
  return respondFriendRequestAction(input, true);
}

export async function rejectFriendRequestAction(input: unknown) {
  return respondFriendRequestAction(input, false);
}

export async function removeFriendAction(input: unknown): Promise<FriendActionResult> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = userIdSchema.safeParse(input);
  if (!parsed.success || parsed.data.userId === user.id) return { ok: false, error: "Pengguna tidak valid" };

  const targetId = parsed.data.userId;
  const deleted = await prisma.friendRequest.deleteMany({
    where: {
      status: "ACCEPTED",
      OR: [
        { requesterId: user.id, recipientId: targetId },
        { requesterId: targetId, recipientId: user.id },
      ],
    },
  });

  if (deleted.count === 0) return { ok: false, error: "Pertemanan tidak ditemukan" };

  refreshFriends(targetId);
  return { ok: true };
}
