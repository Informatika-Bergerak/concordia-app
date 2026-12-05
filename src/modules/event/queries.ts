import { prisma } from "@/lib/db";
import { emitEventUpdate } from "@/lib/realtime/event-events";
import { emitGroupEvent } from "@/lib/realtime/group-events";
import type { EventItem, EventStatus } from "./types";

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

/** Deletes events that ended at least 1 hour ago so finished events are cleaned up automatically. */
export async function cleanupExpiredEvents() {
  const now = Date.now();
  const oneHourMs = 60 * 60 * 1000;
  const cutoffDate = new Date(now + 24 * oneHourMs);
  const candidates = await prisma.event.findMany({
    where: { endDate: { lte: cutoffDate } },
    select: { id: true, endDate: true, endTime: true },
  });
  const expiredIds = candidates
    .filter((evt) => {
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
