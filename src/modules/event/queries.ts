import { prisma } from "@/lib/db";
import { emitEventUpdate } from "@/lib/realtime/event-events";
import { emitGroupEvent } from "@/lib/realtime/group-events";
import { getDisplayName } from "@/lib/users/display-name";
import type { EventItem, EventModerationNotificationItem, EventStatus, PendingEventItem } from "./types";

function dateString(value: Date) {
  return value.toISOString().slice(0, 10);
}

function mapEvent(event: {
  id: number;
  title: string;
  description: string;
  startDate: Date;
  startTime: string;
  endDate: Date;
  endTime: string;
  location: string;
  isOnline: boolean;
  groupId: number | null;
  group: { name: string } | null;
  groupName: string | null;
  category: string;
  coverImage: string | null;
  status: EventStatus;
  creatorId: number;
  createdAt: Date;
  creator: { name: string; fotoProfil: string | null; jurusan: string | null };
  participants: { userId: number; user: { id: number; name: string; fotoProfil: string | null } }[];
  interests: { userId: number }[];
}): EventItem {
  return {
    id: String(event.id),
    title: event.title,
    description: event.description,
    startDate: dateString(event.startDate),
    startTime: event.startTime,
    endDate: dateString(event.endDate),
    endTime: event.endTime,
    location: event.location,
    isOnline: event.isOnline,
    groupId: event.groupId,
    groupName: event.group?.name ?? event.groupName,
    category: event.category,
    coverImage: event.coverImage,
    creatorId: event.creatorId,
    creatorName: event.creator.name,
    creatorFoto: event.creator.fotoProfil,
    creatorJurusan: event.creator.jurusan,
    createdAt: event.createdAt.toISOString(),
    status: event.status,
    participants: event.participants.map((item) => item.userId),
    participantUsers: event.participants.map((item) => item.user),
    interested: event.interests.map((item) => item.userId),
  };
}

export async function getJoinedGroups(userId: number) {
  return prisma.groupMember.findMany({
    where: { userId },
    orderBy: { group: { name: "asc" } },
    select: { group: { select: { id: true, name: true } } },
  }).then((items) => items.map((item) => item.group));
}

const eventInclude = {
  creator: { select: { name: true, fotoProfil: true, jurusan: true } },
  group: { select: { name: true } },
  participants: { select: { userId: true, user: { select: { id: true, name: true, fotoProfil: true } } } },
  interests: { select: { userId: true } },
} as const;

/** Deletes events that ended or were cancelled at least 1 hour ago so finished/cancelled events are cleaned up automatically. */
export async function cleanupExpiredEvents() {
  const now = Date.now();
  const oneHourMs = 60 * 60 * 1000;
  const cutoffDate = new Date(now + 24 * oneHourMs);
  const candidates = await prisma.event.findMany({
    where: {
      OR: [
        { endDate: { lte: cutoffDate } },
        { status: "CANCELLED" },
      ],
    },
    select: { id: true, status: true, cancelledAt: true, updatedAt: true, endDate: true, endTime: true },
  });
  const expiredIds = candidates
    .filter((evt) => {
      if (evt.status === "CANCELLED") {
        const cancelledMs = (evt.cancelledAt ?? evt.updatedAt).getTime();
        return Number.isFinite(cancelledMs) && now - cancelledMs >= oneHourMs;
      }
      const dateStr = evt.endDate.toISOString().slice(0, 10);
      const endMs = new Date(`${dateStr}T${evt.endTime}:00`).getTime();
      return Number.isFinite(endMs) && now - endMs >= oneHourMs;
    })
    .map((evt) => evt.id);
  if (expiredIds.length > 0) {
    const expiredIdSet = new Set(expiredIds);
    const shareMessages = await prisma.groupMessage.findMany({
      where: { content: { startsWith: "📅 Event: " } },
      select: { id: true, groupId: true, content: true },
    });
    const expiredMessages = shareMessages.filter((msg) => {
      const match = msg.content.match(/\/event\?event=(\d+)/);
      return match ? expiredIdSet.has(Number(match[1])) : false;
    });
    if (expiredMessages.length > 0) {
      await prisma.groupMessage.deleteMany({
        where: { id: { in: expiredMessages.map((m) => m.id) } },
      });
      for (const groupId of new Set(expiredMessages.map((m) => m.groupId))) {
        emitGroupEvent(groupId, "message.deleted");
      }
    }

    await prisma.event.deleteMany({ where: { id: { in: expiredIds } } });
    emitEventUpdate({ type: "event.deleted" });
  }
}

export async function getEvents(userId: number): Promise<EventItem[]> {
  await cleanupExpiredEvents();
  const events = await prisma.event.findMany({
    where: {
      moderationStatus: "APPROVED",
      OR: [
        { groupId: null },
        { group: { members: { some: { userId } } } },
      ],
    },
    orderBy: { createdAt: "desc" },
    include: eventInclude,
  });
  return events.map(mapEvent);
}

export async function getLikedEvents(userId: number): Promise<EventItem[]> {
  await cleanupExpiredEvents();
  const events = await prisma.event.findMany({
    where: {
      moderationStatus: "APPROVED",
      interests: { some: { userId } },
      OR: [
        { groupId: null },
        { group: { members: { some: { userId } } } },
      ],
    },
    orderBy: { createdAt: "desc" },
    include: eventInclude,
  });
  return events.map(mapEvent);
}

/** Fetches custom-location events waiting for moderator/admin confirmation. */
export async function getPendingModerationEvents(): Promise<PendingEventItem[]> {
  const events = await prisma.event.findMany({
    where: { moderationStatus: "PENDING" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      location: true,
      isOnline: true,
      category: true,
      startDate: true,
      startTime: true,
      endDate: true,
      endTime: true,
      createdAt: true,
      creator: { select: { name: true, nickname: true, username: true } },
    },
  });

  return events.map((event) => ({
    id: event.id,
    title: event.title,
    location: event.location,
    isOnline: event.isOnline,
    category: event.category,
    startDate: dateString(event.startDate),
    startTime: event.startTime,
    endDate: dateString(event.endDate),
    endTime: event.endTime,
    createdAt: event.createdAt.toISOString(),
    creatorName: getDisplayName(event.creator.nickname, event.creator.name),
    creatorUsername: event.creator.username,
  }));
}

/** Fetches event moderation notifications for a user (admin/moderator or event creator). */
export async function getEventModerationNotifications(
  userId: number,
): Promise<EventModerationNotificationItem[]> {
  const rows = await prisma.eventModerationNotification.findMany({
    where: { recipientId: userId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      eventId: true,
      decision: true,
      isRead: true,
      createdAt: true,
      event: { select: { title: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    eventId: row.eventId,
    eventTitle: row.event.title,
    decision: row.decision,
    isRead: row.isRead,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Counts unread event moderation notifications for a user. */
export async function getUnreadEventModerationNotificationCount(userId: number): Promise<number> {
  return prisma.eventModerationNotification.count({
    where: { recipientId: userId, isRead: false },
  });
}
