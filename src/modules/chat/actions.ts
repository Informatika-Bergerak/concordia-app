"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { publish } from "@/lib/realtime/hub";
import { topics } from "@/lib/realtime/topics";
import { createNotification } from "@/modules/notification/service";
import { getDirectThreadByPartner, searchChatCandidates } from "./queries";
import { canEditDirectMessage, canMessageRecipient, canonicalPair, isDirectParticipant } from "./rules";
import {
  deleteDirectMessageSchema,
  editDirectMessageSchema,
  sendDirectMessageSchema,
  startDirectChatSchema,
} from "./schemas";
import type { ChatUserCandidate } from "./types";

export type ChatActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

function emitDirectMessage(userOneId: number, userTwoId: number, conversationId: number, type = "dm.message") {
  publish([topics.user(userOneId), topics.user(userTwoId)], type, { conversationId });
}

export async function sendDirectMessageToUserAction(
  input: unknown,
): Promise<ChatActionResult<{ conversationId: number; messageId: number }>> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = startDirectChatSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { recipientId, content, imageUrl } = parsed.data;
  if (recipientId === user.id) return { ok: false, error: "Tidak dapat mengirim pesan ke diri sendiri" };

  const recipient = await prisma.user.findUnique({
    where: { id: recipientId },
    select: { id: true, isActive: true },
  });
  const blockReason = canMessageRecipient(user.id, recipient);
  if (blockReason) return { ok: false, error: blockReason };

  const [userOneId, userTwoId] = canonicalPair(user.id, recipientId);
  const senderIsOne = user.id === userOneId;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const conv = await tx.directConversation.upsert({
        where: { userOneId_userTwoId: { userOneId, userTwoId } },
        create: { userOneId, userTwoId },
        update: {},
        select: { id: true },
      });

      const msg = await tx.directMessage.create({
        data: {
          conversationId: conv.id,
          senderId: user.id,
          content: content.trim(),
          imageUrl: imageUrl ?? null,
        },
        select: { id: true },
      });

      await tx.directConversation.update({
        where: { id: conv.id },
        data: {
          lastMessageAt: new Date(),
          ...(senderIsOne ? { userTwoUnread: { increment: 1 } } : { userOneUnread: { increment: 1 } }),
        },
        select: { id: true },
      });

      return { conversationId: conv.id, messageId: msg.id };
    });

    revalidatePath("/chat");
    revalidatePath(`/chat/${result.conversationId}`);
    await createNotification({
      recipientId,
      kind: "chat.message",
      title: "Pesan baru",
      body: `${user.name} mengirim pesan kepada Anda.`,
      href: `/chat/${result.conversationId}`,
    });
    emitDirectMessage(userOneId, userTwoId, result.conversationId);
    return { ok: true, ...result };
  } catch (error) {
    console.error("[chat] Gagal memulai percakapan:", (error as Error).message);
    return { ok: false, error: "Gagal mengirim pesan, coba lagi" };
  }
}

export async function sendDirectMessageAction(
  input: unknown,
): Promise<ChatActionResult<{ messageId: number }>> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = sendDirectMessageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { conversationId, content, imageUrl } = parsed.data;
  const conv = await prisma.directConversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      userOneId: true,
      userTwoId: true,
      userOne: { select: { isActive: true } },
      userTwo: { select: { isActive: true } },
    },
  });

  if (!conv || !isDirectParticipant(user.id, conv)) {
    return { ok: false, error: "Percakapan tidak ditemukan" };
  }

  const senderIsOne = conv.userOneId === user.id;
  const partnerActive = senderIsOne ? conv.userTwo.isActive : conv.userOne.isActive;
  if (!partnerActive) {
    return { ok: false, error: "Pengguna sudah tidak aktif" };
  }

  try {
    const messageId = await prisma.$transaction(async (tx) => {
      const msg = await tx.directMessage.create({
        data: {
          conversationId,
          senderId: user.id,
          content: content.trim(),
          imageUrl: imageUrl ?? null,
        },
        select: { id: true },
      });

      await tx.directConversation.update({
        where: { id: conversationId },
        data: {
          lastMessageAt: new Date(),
          ...(senderIsOne ? { userTwoUnread: { increment: 1 } } : { userOneUnread: { increment: 1 } }),
        },
        select: { id: true },
      });

      return msg.id;
    });

    revalidatePath("/chat");
    revalidatePath(`/chat/${conversationId}`);
    const recipientId = senderIsOne ? conv.userTwoId : conv.userOneId;
    await createNotification({
      recipientId,
      kind: "chat.message",
      title: "Pesan baru",
      body: `${user.name} mengirim pesan kepada Anda.`,
      href: `/chat/${conversationId}`,
    });
    emitDirectMessage(conv.userOneId, conv.userTwoId, conversationId);
    return { ok: true, messageId };
  } catch (error) {
    console.error("[chat] Gagal mengirim pesan:", (error as Error).message);
    return { ok: false, error: "Gagal mengirim pesan, coba lagi" };
  }
}

export async function editDirectMessageAction(input: unknown): Promise<ChatActionResult> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = editDirectMessageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { conversationId, messageId, content } = parsed.data;
  const msg = await prisma.directMessage.findFirst({
    where: { id: messageId, conversationId },
    select: {
      id: true,
      senderId: true,
      deletedAt: true,
      createdAt: true,
      conversation: { select: { userOneId: true, userTwoId: true } },
    },
  });

  if (!msg || !isDirectParticipant(user.id, msg.conversation)) {
    return { ok: false, error: "Pesan tidak ditemukan" };
  }
  if (!canEditDirectMessage(msg, user.id)) {
    return { ok: false, error: "Pesan hanya dapat diedit dalam 30 menit" };
  }

  await prisma.directMessage.update({
    where: { id: messageId },
    data: { content: content.trim() },
    select: { id: true },
  });

  revalidatePath("/chat");
  revalidatePath(`/chat/${conversationId}`);
  emitDirectMessage(msg.conversation.userOneId, msg.conversation.userTwoId, conversationId, "dm.updated");
  return { ok: true };
}

export async function deleteDirectMessageAction(input: unknown): Promise<ChatActionResult> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = deleteDirectMessageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { conversationId, messageId } = parsed.data;
  const msg = await prisma.directMessage.findFirst({
    where: { id: messageId, conversationId, deletedAt: null },
    select: {
      id: true,
      senderId: true,
      conversation: { select: { userOneId: true, userTwoId: true } },
    },
  });

  if (!msg || msg.senderId !== user.id) {
    return { ok: false, error: "Pesan tidak ditemukan" };
  }

  await prisma.directMessage.update({
    where: { id: messageId },
    data: { deletedAt: new Date() },
    select: { id: true },
  });

  revalidatePath("/chat");
  revalidatePath(`/chat/${conversationId}`);
  emitDirectMessage(msg.conversation.userOneId, msg.conversation.userTwoId, conversationId, "dm.deleted");
  return { ok: true };
}

export async function searchChatUsersAction(query: string): Promise<ChatUserCandidate[]> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  return searchChatCandidates(user.id, query);
}

export async function getDirectThreadAction(partnerId: number) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  return getDirectThreadByPartner(partnerId, user.id);
}
