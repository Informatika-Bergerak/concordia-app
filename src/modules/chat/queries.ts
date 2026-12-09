import "server-only";

import { prisma } from "@/lib/db";
import { getDisplayName } from "@/lib/users/display-name";
import { canMessageRecipient, canonicalPair, formatMessagePreview, isDirectParticipant } from "./rules";
import type {
  ChatPartner,
  ChatUserCandidate,
  DirectChatMessageItem,
  DirectConversationDetail,
  DirectConversationSummary,
} from "./types";

const partnerSelect = {
  id: true,
  username: true,
  name: true,
  nickname: true,
  fotoProfil: true,
  jurusan: true,
  role: true,
  userType: true,
} as const;

type RawPartner = {
  id: number;
  username: string;
  name: string;
  nickname: string | null;
  fotoProfil: string | null;
  jurusan: string | null;
  role: ChatPartner["role"];
  userType: ChatPartner["userType"];
};

function toPartner(row: RawPartner): ChatPartner {
  return {
    id: row.id,
    username: row.username,
    name: getDisplayName(row.nickname, row.name),
    fotoProfil: row.fotoProfil,
    jurusan: row.jurusan,
    role: row.role,
    userType: row.userType,
  };
}

export async function getDirectConversations(userId: number): Promise<DirectConversationSummary[]> {
  const rows = await prisma.directConversation.findMany({
    where: { OR: [{ userOneId: userId }, { userTwoId: userId }] },
    orderBy: [{ lastMessageAt: "desc" }, { id: "desc" }],
    take: 100,
    select: {
      id: true,
      userOneId: true,
      userTwoId: true,
      userOneUnread: true,
      userTwoUnread: true,
      lastMessageAt: true,
      userOne: { select: partnerSelect },
      userTwo: { select: partnerSelect },
      messages: {
        where: { deletedAt: null },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
        select: { senderId: true, content: true, imageUrl: true, createdAt: true },
      },
    },
  });

  return rows.map((row) => {
    const isOne = row.userOneId === userId;
    const partnerRow = isOne ? row.userTwo : row.userOne;
    const unread = isOne ? row.userOneUnread : row.userTwoUnread;
    const last = row.messages[0] ?? null;
    const activityAt = last?.createdAt ?? row.lastMessageAt;

    return {
      id: row.id,
      partner: toPartner(partnerRow),
      lastMessage: last ? formatMessagePreview(last.content, last.imageUrl) : null,
      lastMessageIsMine: last ? last.senderId === userId : false,
      lastMessageAt: activityAt.toISOString(),
      unread,
    };
  });
}

async function checkFriendship(userA: number, userB: number): Promise<boolean> {
  const rel = await prisma.friendRequest.findFirst({
    where: {
      status: "ACCEPTED",
      OR: [
        { requesterId: userA, recipientId: userB },
        { requesterId: userB, recipientId: userA },
      ],
    },
    select: { id: true },
  });
  return rel !== null;
}

export async function getDirectConversation(
  conversationId: number,
  viewerId: number,
): Promise<DirectConversationDetail | null> {
  const row = await prisma.directConversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      userOneId: true,
      userTwoId: true,
      userOneUnread: true,
      userTwoUnread: true,
      userOne: { select: partnerSelect },
      userTwo: { select: partnerSelect },
      messages: {
        where: { deletedAt: null },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 200,
        select: {
          id: true,
          senderId: true,
          content: true,
          imageUrl: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
  });

  if (!row || !isDirectParticipant(viewerId, row)) return null;

  const isOne = row.userOneId === viewerId;
  const unread = isOne ? row.userOneUnread : row.userTwoUnread;
  if (unread > 0) {
    await prisma.directConversation.update({
      where: { id: row.id },
      data: isOne ? { userOneUnread: 0 } : { userTwoUnread: 0 },
      select: { id: true },
    });
  }

  const partnerRow = isOne ? row.userTwo : row.userOne;
  const partner = toPartner(partnerRow);
  const isFriend = await checkFriendship(viewerId, partner.id);

  const messages: DirectChatMessageItem[] = row.messages.map((m) => {
    const isMine = m.senderId === viewerId;
    return {
      id: m.id,
      senderId: m.senderId,
      senderName: isMine ? "Anda" : partner.name,
      senderPhoto: isMine ? null : partner.fotoProfil,
      content: m.content,
      imageUrl: m.imageUrl,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
      isEdited: m.updatedAt.getTime() - m.createdAt.getTime() > 1000,
      isMine,
    };
  });

  return {
    id: row.id,
    partner,
    isFriend,
    messages,
  };
}

export type NewDirectConversationResult =
  | { kind: "existing"; conversationId: number }
  | { kind: "draft"; conversation: DirectConversationDetail };

export async function getNewDirectConversation(
  targetUserId: number,
  viewerId: number,
): Promise<NewDirectConversationResult | null> {
  if (!Number.isInteger(targetUserId) || targetUserId <= 0 || targetUserId === viewerId) return null;

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { ...partnerSelect, isActive: true },
  });
  if (!target || canMessageRecipient(viewerId, target) !== null) return null;

  const [userOneId, userTwoId] = canonicalPair(viewerId, targetUserId);
  const existing = await prisma.directConversation.findUnique({
    where: { userOneId_userTwoId: { userOneId, userTwoId } },
    select: { id: true },
  });
  if (existing) return { kind: "existing", conversationId: existing.id };

  const isFriend = await checkFriendship(viewerId, targetUserId);
  return {
    kind: "draft",
    conversation: {
      id: null,
      partner: toPartner(target),
      isFriend,
      messages: [],
    },
  };
}

export async function getDirectThreadByPartner(
  partnerId: number,
  viewerId: number,
): Promise<{ conversationId: number | null; messages: DirectChatMessageItem[] }> {
  if (!Number.isInteger(partnerId) || partnerId <= 0 || partnerId === viewerId) {
    return { conversationId: null, messages: [] };
  }
  const [userOneId, userTwoId] = canonicalPair(viewerId, partnerId);
  const conv = await prisma.directConversation.findUnique({
    where: { userOneId_userTwoId: { userOneId, userTwoId } },
    select: { id: true },
  });
  if (!conv) return { conversationId: null, messages: [] };
  const detail = await getDirectConversation(conv.id, viewerId);
  return detail
    ? { conversationId: detail.id, messages: detail.messages }
    : { conversationId: null, messages: [] };
}

export async function searchChatCandidates(viewerId: number, rawQuery: string): Promise<ChatUserCandidate[]> {
  const query = rawQuery.trim().slice(0, 80);

  const friendRows = await prisma.friendRequest.findMany({
    where: {
      status: "ACCEPTED",
      OR: [{ requesterId: viewerId }, { recipientId: viewerId }],
    },
    select: { requesterId: true, recipientId: true },
  });
  const friendIds = new Set(
    friendRows.map((r) => (r.requesterId === viewerId ? r.recipientId : r.requesterId)),
  );

  const users = await prisma.user.findMany({
    where: {
      isActive: true,
      id: { not: viewerId },
      ...(query
        ? {
            OR: [
              { username: { contains: query, mode: "insensitive" } },
              { name: { contains: query, mode: "insensitive" } },
              { nickname: { contains: query, mode: "insensitive" } },
              { jurusan: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ name: "asc" }],
    take: query ? 25 : 20,
    select: partnerSelect,
  });

  const candidates: ChatUserCandidate[] = users.map((u) => ({
    ...toPartner(u),
    isFriend: friendIds.has(u.id),
  }));

  // Teman muncul lebih dulu agar mudah dijangkau.
  candidates.sort((a, b) => Number(b.isFriend) - Number(a.isFriend) || a.name.localeCompare(b.name, "id"));
  return candidates;
}
