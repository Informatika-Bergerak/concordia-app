import { prisma } from "@/lib/db";
import { cleanupExpiredEvents } from "@/modules/event/queries";
import type { GroupListItem, GroupDetail, GroupChatMessage, GroupMemberListItem, GroupJoinRequestListItem } from "./types";

function getDisplayName(nickname: string | null, name: string): string {
  return nickname || name;
}

export async function getPublicGroups(userId: number, query = "") {
  const groups = await prisma.group.findMany({
    where: {
      visibility: "PUBLIC",
      members: { none: { userId } },
      ...(query.trim() ? { OR: [{ name: { contains: query, mode: "insensitive" } }, { description: { contains: query, mode: "insensitive" } }, { creator: { name: { contains: query, mode: "insensitive" } } }, { creator: { nickname: { contains: query, mode: "insensitive" } } }] } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      name: true,
      description: true,
      photo: true,
      creator: { select: { name: true, nickname: true } },
      members: { where: { userId }, select: { id: true } },
      joinRequests: { where: { userId }, select: { status: true } },
      _count: { select: { members: true } },
    },
  });
  return groups.map(({ members, joinRequests, _count, ...group }) => ({
    ...group,
    memberCount: _count.members,
    isMember: members.length > 0,
    requestStatus: joinRequests[0]?.status === "PENDING" ? "PENDING" : null,
  }));
}

export async function getPublicGroupsByUser(userId: number, viewerId?: number): Promise<{ id: number; name: string; description: string | null; photo: string | null; memberCount: number }[]> {
  if (viewerId !== undefined && viewerId !== userId) {
    const target = await prisma.user.findUnique({ where: { id: userId }, select: { isProfilePrivate: true } });
    if (!target || target.isProfilePrivate) return [];
  }
  const memberships = await prisma.groupMember.findMany({
    where: { userId, group: { visibility: "PUBLIC" } },
    select: { group: { select: { id: true, name: true, description: true, photo: true, _count: { select: { members: true } } } } },
    orderBy: { joinedAt: "desc" },
    take: 50,
  });
  return memberships.map(({ group }) => ({ id: group.id, name: group.name, description: group.description, photo: group.photo, memberCount: group._count.members }));
}

export async function getUserGroups(userId: number): Promise<GroupListItem[]> {
  const memberships = await prisma.groupMember.findMany({ where: { userId }, select: { joinedAt: true, group: { select: { id: true, name: true, description: true, photo: true, createdAt: true, _count: { select: { members: true } }, messages: { where: { deletedAt: null }, take: 1, orderBy: { createdAt: "desc" }, select: { content: true, createdAt: true, senderId: true } } } } }, orderBy: { group: { updatedAt: "desc" } } });
  const visibleMessages = memberships.flatMap(({ joinedAt, group }) =>
    group.messages.filter((message) => message.createdAt >= joinedAt),
  );
  const senderIds = visibleMessages.map((message) => message.senderId);
  const senders = senderIds.length ? await prisma.user.findMany({ where: { id: { in: [...new Set(senderIds)] } }, select: { id: true, name: true, nickname: true } }) : [];
  const senderMap = new Map(senders.map((sender) => [sender.id, getDisplayName(sender.nickname, sender.name)]));
  return memberships.map(({ joinedAt, group }) => { const rawLast = group.messages[0]; const last = rawLast && rawLast.createdAt >= joinedAt ? rawLast : null; return { id: group.id, name: group.name, description: group.description, photo: group.photo, createdAt: group.createdAt, memberCount: group._count.members, lastMessage: last ? { content: last.content, senderName: senderMap.get(last.senderId) ?? "Unknown", createdAt: last.createdAt } : null }; });
}

export async function getGroupDetail(groupId: number, userId: number): Promise<GroupDetail | null> {
  const membership = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } }, select: { id: true } });
  if (!membership) return null;
  const group = await prisma.group.findUnique({ where: { id: groupId }, select: { id: true, name: true, description: true, photo: true, visibility: true, creatorId: true, creator: { select: { name: true, nickname: true } }, _count: { select: { members: true } } } });
  if (!group) return null;
  return { ...group, creatorName: getDisplayName(group.creator.nickname, group.creator.name), memberCount: group._count.members };
}

export async function getGroupMessages(groupId: number, userId: number, cursor?: number): Promise<GroupChatMessage[]> {
  const membership = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } }, select: { id: true, joinedAt: true } });
  if (!membership) return [];
  await cleanupExpiredEvents();
  const messages = await prisma.groupMessage.findMany({ where: { groupId, deletedAt: null, createdAt: { gte: membership.joinedAt }, ...(cursor ? { id: { lt: cursor } } : {}) }, take: 50, orderBy: { createdAt: "asc" }, select: { id: true, content: true, imageUrl: true, createdAt: true, updatedAt: true, deletedAt: true, senderId: true, isSystem: true } });
  const senders = messages.length ? await prisma.user.findMany({ where: { id: { in: [...new Set(messages.map((message) => message.senderId))] } }, select: { id: true, name: true } }) : [];
  const senderMap = new Map(senders.map((sender) => [sender.id, sender.name]));

  const messageEventIds = new Map<number, number>();
  for (const message of messages) {
    if (message.content.startsWith("📅 Event: ")) {
      const match = message.content.match(/\/event\?event=(\d+)/);
      if (match) messageEventIds.set(message.id, Number(match[1]));
    }
  }
  const uniqueEventIds = [...new Set(messageEventIds.values())];
  const events = uniqueEventIds.length
    ? await prisma.event.findMany({
        where: { id: { in: uniqueEventIds } },
        select: {
          id: true,
          title: true,
          description: true,
          coverImage: true,
          startDate: true,
          startTime: true,
          endDate: true,
          endTime: true,
          location: true,
          isOnline: true,
          status: true,
          creatorId: true,
          creator: { select: { name: true, nickname: true, fotoProfil: true } },
          group: { select: { name: true, photo: true } },
          groupName: true,
          _count: { select: { participants: true } },
          participants: { where: { userId }, select: { userId: true } },
        },
      })
    : [];
  const eventMap = new Map(
    events.map((evt) => [
      evt.id,
      {
        id: evt.id,
        title: evt.title,
        description: evt.description,
        coverImage: evt.coverImage,
        startDate: evt.startDate.toISOString().slice(0, 10),
        startTime: evt.startTime,
        endDate: evt.endDate.toISOString().slice(0, 10),
        endTime: evt.endTime,
        location: evt.location,
        isOnline: evt.isOnline,
        status: evt.status,
        creatorId: evt.creatorId,
        creatorName: getDisplayName(evt.creator.nickname, evt.creator.name),
        creatorPhoto: evt.creator.fotoProfil,
        groupName: evt.group?.name ?? evt.groupName,
        groupPhoto: evt.group?.photo ?? null,
        participantCount: evt._count.participants,
        isJoined: evt.participants.length > 0,
      },
    ]),
  );

  // Clean up any shared event messages whose event no longer exists (e.g. expired/deleted earlier)
  const orphanedMsgIds = messages
    .filter((m) => {
      const eid = messageEventIds.get(m.id);
      return eid !== undefined && !eventMap.has(eid);
    })
    .map((m) => m.id);
  if (orphanedMsgIds.length > 0) {
    await prisma.groupMessage.deleteMany({ where: { id: { in: orphanedMsgIds } } });
  }
  const orphanedSet = new Set(orphanedMsgIds);

  return messages
    .filter((message) => !orphanedSet.has(message.id))
    .map((message) => {
      const eventId = messageEventIds.get(message.id);
      return {
        ...message,
        senderName: senderMap.get(message.senderId) ?? "Unknown",
        isSystem: message.isSystem,
        sharedEvent: eventId ? (eventMap.get(eventId) ?? null) : null,
      };
    });
}

export async function getGroupMembers(groupId: number, userId: number): Promise<GroupMemberListItem[]> {
  const membership = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } }, select: { id: true } });
  if (!membership) return [];
  const members = await prisma.groupMember.findMany({ where: { groupId }, orderBy: { joinedAt: "asc" }, select: { id: true, userId: true, role: true, joinedAt: true } });
  const users = await prisma.user.findMany({ where: { id: { in: members.map((member) => member.userId) } }, select: { id: true, name: true, nickname: true, username: true, fotoProfil: true } });
  const userMap = new Map(users.map((user) => [user.id, user]));
  return members.map((member) => {
    const user = userMap.get(member.userId);
    return {
      id: member.id,
      userId: member.userId,
      name: user ? getDisplayName(user.nickname, user.name) : "Unknown",
      username: user?.username ?? "",
      role: member.role,
      photo: user?.fotoProfil ?? null,
      joinedAt: member.joinedAt,
    };
  });
}

export async function getGroupJoinRequests(groupId: number, userId: number): Promise<GroupJoinRequestListItem[]> {
  const manager = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } }, select: { role: true } });
  if (!manager || (manager.role !== "OWNER" && manager.role !== "ADMIN")) return [];
  const requests = await prisma.groupJoinRequest.findMany({ where: { groupId, status: "PENDING" }, orderBy: { createdAt: "asc" }, select: { id: true, userId: true, createdAt: true, user: { select: { name: true, fotoProfil: true } } } });
  return requests.map((request) => ({ id: request.id, userId: request.userId, name: request.user.name, photo: request.user.fotoProfil, createdAt: request.createdAt }));
}

export async function getJoinRequestStatus(groupId: number, userId: number) {
  const request = await prisma.groupJoinRequest.findUnique({ where: { groupId_userId: { groupId, userId } }, select: { status: true } });
  return request?.status ?? null;
}


export async function getGroupEvents(groupId: number): Promise<import("./types").GroupEventSummary[]> {
  await cleanupExpiredEvents();
  const events = await prisma.event.findMany({
    where: { groupId, moderationStatus: "APPROVED", status: { not: "CANCELLED" } },
    orderBy: [{ startDate: "asc" }, { startTime: "asc" }],
    select: { id: true, title: true, startDate: true, startTime: true, endDate: true, endTime: true, status: true },
  });
  return events.map((evt) => ({
    id: evt.id,
    title: evt.title,
    startDate: evt.startDate.toISOString().slice(0, 10),
    startTime: evt.startTime,
    endDate: evt.endDate.toISOString().slice(0, 10),
    endTime: evt.endTime,
    status: evt.status,
  }));
}

export async function searchPotentialMembers(groupId: number, query: string) {
  if (!query.trim()) return [];
  const members = await prisma.groupMember.findMany({ where: { groupId }, select: { userId: true } });
  const users = await prisma.user.findMany({ where: { id: { notIn: members.map((member) => member.userId) }, isActive: true, OR: [{ name: { contains: query, mode: "insensitive" } }, { nickname: { contains: query, mode: "insensitive" } }, { username: { contains: query, mode: "insensitive" } }] }, take: 10, select: { id: true, name: true, nickname: true, fotoProfil: true } });
  return users.map((user) => ({ id: user.id, name: getDisplayName(user.nickname, user.name), photo: user.fotoProfil }));
}
