import "server-only";

import { getCurrentUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { parseHashtags } from "@/lib/forum/hashtags";
import type { EventStatus, GroupVisibility } from "@/generated/prisma/enums";

export type SearchGroupItem = {
  id: number;
  name: string;
  description: string | null;
  photo: string | null;
  visibility: GroupVisibility;
  memberCount: number;
  isMember: boolean;
  isPending: boolean;
};

export type SearchEventItem = {
  id: number;
  title: string;
  description: string;
  startDate: string;
  startTime: string;
  location: string;
  isOnline: boolean;
  category: string;
  status: EventStatus;
  groupName: string | null;
  participantCount: number;
};

export type TrendingHashtag = {
  tag: string;
  count: number;
};

function mapGroup(group: {
  id: number;
  name: string;
  description: string | null;
  photo: string | null;
  visibility: GroupVisibility;
  _count: { members: number };
  members: { id: number }[];
  joinRequests: { id: number }[];
}): SearchGroupItem {
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    photo: group.photo,
    visibility: group.visibility,
    memberCount: group._count.members,
    isMember: group.members.length > 0,
    isPending: group.joinRequests.length > 0,
  };
}

function mapEvent(event: {
  id: number;
  title: string;
  description: string;
  startDate: Date;
  startTime: string;
  location: string;
  isOnline: boolean;
  category: string;
  status: EventStatus;
  groupName: string | null;
  group: { name: string } | null;
  _count: { participants: number };
}): SearchEventItem {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    startDate: event.startDate.toISOString().slice(0, 10),
    startTime: event.startTime,
    location: event.location,
    isOnline: event.isOnline,
    category: event.category,
    status: event.status,
    groupName: event.group?.name ?? event.groupName,
    participantCount: event._count.participants,
  };
}

/** Search public groups and groups the current user has joined. */
export async function searchGroups(query: string, limit = 20): Promise<SearchGroupItem[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const normalized = query.trim().slice(0, 80);
  if (!normalized) return [];

  const groups = await prisma.group.findMany({
    where: {
      AND: [
        { OR: [{ visibility: "PUBLIC" }, { members: { some: { userId: user.id } } }] },
        { OR: [{ name: { contains: normalized, mode: "insensitive" } }, { description: { contains: normalized, mode: "insensitive" } }] },
      ],
    },
    orderBy: [{ members: { _count: "desc" } }, { createdAt: "desc" }],
    take: limit,
    select: {
      id: true,
      name: true,
      description: true,
      photo: true,
      visibility: true,
      _count: { select: { members: true } },
      members: { where: { userId: user.id }, select: { id: true } },
      joinRequests: { where: { userId: user.id, status: "PENDING" }, select: { id: true } },
    },
  });

  return groups.map(mapGroup);
}

/** Browse discoverable public groups when no search query is entered. */
export async function getExploreGroups(limit = 6): Promise<SearchGroupItem[]> {
  const user = await getCurrentUser();
  if (!user) return [];

  const groups = await prisma.group.findMany({
    where: { OR: [{ visibility: "PUBLIC" }, { members: { some: { userId: user.id } } }] },
    orderBy: [{ members: { _count: "desc" } }, { createdAt: "desc" }],
    take: limit,
    select: {
      id: true,
      name: true,
      description: true,
      photo: true,
      visibility: true,
      _count: { select: { members: true } },
      members: { where: { userId: user.id }, select: { id: true } },
      joinRequests: { where: { userId: user.id, status: "PENDING" }, select: { id: true } },
    },
  });

  return groups.map(mapGroup);
}

/** Search visible campus and group events by title, description, location, or category. */
export async function searchEvents(query: string, limit = 20): Promise<SearchEventItem[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const normalized = query.trim().slice(0, 80);
  if (!normalized) return [];

  const events = await prisma.event.findMany({
    where: {
      moderationStatus: "APPROVED",
      AND: [
        { OR: [{ groupId: null }, { group: { members: { some: { userId: user.id } } } }] },
        {
          OR: [
            { title: { contains: normalized, mode: "insensitive" } },
            { description: { contains: normalized, mode: "insensitive" } },
            { location: { contains: normalized, mode: "insensitive" } },
            { category: { contains: normalized, mode: "insensitive" } },
          ],
        },
      ],
    },
    orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    take: limit,
    select: {
      id: true,
      title: true,
      description: true,
      startDate: true,
      startTime: true,
      location: true,
      isOnline: true,
      category: true,
      status: true,
      groupName: true,
      group: { select: { name: true } },
      _count: { select: { participants: true } },
    },
  });

  return events.map(mapEvent);
}

/** Fetch upcoming visible events for discovery before typing a query. */
export async function getUpcomingSearchEvents(limit = 6): Promise<SearchEventItem[]> {
  const user = await getCurrentUser();
  if (!user) return [];

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const events = await prisma.event.findMany({
    where: {
      moderationStatus: "APPROVED",
      status: { not: "CANCELLED" },
      startDate: { gte: today },
      OR: [{ groupId: null }, { group: { members: { some: { userId: user.id } } } }],
    },
    orderBy: [{ startDate: "asc" }, { createdAt: "desc" }],
    take: limit,
    select: {
      id: true,
      title: true,
      description: true,
      startDate: true,
      startTime: true,
      location: true,
      isOnline: true,
      category: true,
      status: true,
      groupName: true,
      group: { select: { name: true } },
      _count: { select: { participants: true } },
    },
  });

  return events.map(mapEvent);
}

/** Extract most frequent hashtags from recent forum posts for quick discovery chips. */
export async function getTrendingHashtags(limit = 6): Promise<TrendingHashtag[]> {
  const user = await getCurrentUser();
  if (!user) return [];

  const posts = await prisma.forumPost.findMany({
    where: {
      author: { isProfilePrivate: false },
    },
    orderBy: { createdAt: "desc" },
    take: 80,
    select: { text: true },
  });

  const counts = new Map<string, { tag: string; count: number }>();
  for (const post of posts) {
    const seenInPost = new Set<string>();
    for (const token of parseHashtags(post.text)) {
      if (seenInPost.has(token.normalized)) continue;
      seenInPost.add(token.normalized);
      const existing = counts.get(token.normalized);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(token.normalized, { tag: `#${token.normalized}`, count: 1 });
      }
    }
  }

  return [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}
