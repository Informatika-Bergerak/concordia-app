import "server-only";
import { getCurrentUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import type { FeedPost } from "./types";
import { getDisplayName } from "@/lib/users/display-name";
import { normalizeHashtagQuery, parseHashtags } from "@/lib/forum/hashtags";

function timeAgo(date: Date) {
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "baru saja";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} menit yang lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam yang lalu`;
  const days = Math.floor(hours / 24);
  return `${days} hari yang lalu`;
}

type CommentRow = {
  id: number;
  parentId: number | null;
  authorId: number;
  text: string;
  gifUrl: string | null;
  isEdited: boolean;
  createdAt: Date;
  author: { name: string; nickname: string | null; role: FeedPost["authorRole"]; userType: FeedPost["authorType"]; trustScore: number; fotoProfil: string | null };
  mentions: { userId: number; user: { name: string; nickname: string | null; username: string } }[];
  _count: { likes: number };
  likes: { id: number }[];
};

function mapComment(comment: CommentRow): FeedPost["comments"][number] {
  return {
    id: String(comment.id),
    parentId: comment.parentId === null ? null : String(comment.parentId),
    authorId: comment.authorId,
    authorName: getDisplayName(comment.author.nickname, comment.author.name),
    authorPhoto: comment.author.fotoProfil,
    authorRole: comment.author.role,
    authorType: comment.author.userType,
    authorTrustScore: comment.author.trustScore,
    timeAgo: timeAgo(comment.createdAt),
    text: comment.text,
    gifUrl: comment.gifUrl ?? undefined,
    isEdited: comment.isEdited,
    likes: comment._count.likes,
    likedByViewer: comment.likes.length > 0,
    mentions: comment.mentions.map((mention) => ({
      userId: mention.userId,
      name: getDisplayName(mention.user.nickname, mention.user.name),
      username: mention.user.username,
    })),
    replies: [],
  };
}

function mapPost(post: {
  id: number;
  authorId: number;
  text: string;
  isEdited: boolean;
  mentions: { userId: number; user: { name: string; nickname: string | null; username: string } }[];
  locationLabel: string | null;
  locationUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  eventTitle: string | null;
  eventDate: string | null;
  eventTime: string | null;
  eventLocation: string | null;
  eventUrl: string | null;
  poll: {
    id: number;
    question: string;
    options: { id: number; text: string; _count: { votes: number } }[];
    votes: { optionId: number; userId: number; user: { id: number; name: string; nickname: string | null; fotoProfil: string | null } }[];
  } | null;
  createdAt: Date;
  author: { name: string; nickname: string | null; role: FeedPost["authorRole"]; userType: FeedPost["authorType"]; trustScore: number; jurusan: string | null; fotoProfil: string | null };
  images: { url: string }[];
  videos: { url: string }[];
  audios: { url: string }[];
  _count: { likes: number; comments: number };
  likes: { id: number }[];
  comments: CommentRow[];
}): FeedPost {
  return mapPostWithViewer(post);
}

function mapPostWithViewer(post: Parameters<typeof mapPost>[0], viewerId?: number): FeedPost {
  const viewerVote = viewerId !== undefined ? post.poll?.votes.find((vote) => vote.userId === viewerId) : undefined;
  return {
    id: String(post.id),
    authorId: post.authorId,
    authorName: getDisplayName(post.author.nickname, post.author.name),
    authorPhoto: post.author.fotoProfil,
    authorRole: post.author.role,
    authorType: post.author.userType,
    authorTrustScore: post.author.trustScore,
    authorMajor: post.author.jurusan ?? "ConCordia",
    timeAgo: timeAgo(post.createdAt),
    text: post.text,
    isEdited: post.isEdited,
    hashtags: parseHashtags(post.text).map((hashtag) => hashtag.value),
    mentions: post.mentions.map((mention) => ({
      userId: mention.userId,
      name: getDisplayName(mention.user.nickname, mention.user.name),
      username: mention.user.username,
    })),
    location: post.locationLabel ? { label: post.locationLabel, url: post.locationUrl ?? undefined, latitude: post.latitude ?? undefined, longitude: post.longitude ?? undefined } : undefined,
    event: post.eventTitle ? { title: post.eventTitle, date: post.eventDate ?? "", time: post.eventTime ?? "", location: post.eventLocation ?? "", url: post.eventUrl ?? undefined } : undefined,
    poll: post.poll
      ? {
          id: String(post.poll.id),
          question: post.poll.question,
          options: post.poll.options.map((option) => ({ id: String(option.id), text: option.text, votes: option._count.votes })),
          viewerOptionId: viewerVote ? String(viewerVote.optionId) : undefined,
          voters: post.poll.votes.map((vote) => ({
            id: vote.user.id,
            name: getDisplayName(vote.user.nickname, vote.user.name),
            photo: vote.user.fotoProfil,
          })),
        }
      : undefined,
    hasImage: post.images.length > 0,
    imageUrl: post.images[0]?.url,
    videoUrl: post.videos[0]?.url,
    audioUrl: post.audios[0]?.url,
    likes: post._count.likes,
    likedByViewer: post.likes.length > 0,
    commentCount: post._count.comments,
    comments: (() => {
      const mapped = post.comments.map(mapComment);
      const byId = new Map(mapped.map((comment) => [comment.id, comment]));
      const roots: typeof mapped = [];
      for (const comment of mapped) {
        if (comment.parentId) byId.get(comment.parentId)?.replies.push(comment);
        else roots.push(comment);
      }
      return roots;
    })(),
  };
}

function visibleAuthorWhere(viewerId: number) {
  return {
    OR: [{ authorId: viewerId }, { author: { isProfilePrivate: false } }],
  };
}

const publicAuthorWhere = {
  author: { isProfilePrivate: false },
} as const;

function buildPostSelect(viewerId: number, publicOnly = false) {
  const commentVisibleWhere = publicOnly ? publicAuthorWhere : visibleAuthorWhere(viewerId);
  return {
    id: true,
    authorId: true,
    text: true,
    isEdited: true,
    mentions: {
      select: { userId: true, user: { select: { name: true, nickname: true, username: true } } },
      orderBy: { id: "asc" as const },
    },
    locationLabel: true,
    locationUrl: true,
    latitude: true,
    longitude: true,
    eventTitle: true,
    eventDate: true,
    eventTime: true,
    eventLocation: true,
    eventUrl: true,
    poll: {
      select: {
        id: true,
        question: true,
        options: { select: { id: true, text: true, _count: { select: { votes: true } } }, orderBy: { id: "asc" as const } },
        votes: {
          select: {
            optionId: true,
            userId: true,
            user: { select: { id: true, name: true, nickname: true, fotoProfil: true } },
          },
          orderBy: { createdAt: "desc" as const },
        },
      },
    },
    createdAt: true,
    author: { select: { name: true, nickname: true, role: true, userType: true, trustScore: true, jurusan: true, fotoProfil: true, isProfilePrivate: true } },
    images: { select: { url: true }, orderBy: { id: "asc" as const }, take: 1 },
    videos: { select: { url: true }, orderBy: { id: "asc" as const }, take: 1 },
    audios: { select: { url: true }, orderBy: { id: "asc" as const }, take: 1 },
    _count: { select: { likes: true, comments: { where: commentVisibleWhere } } },
    likes: { where: { userId: viewerId }, select: { id: true }, take: 1 },
    comments: {
      where: commentVisibleWhere,
      orderBy: { createdAt: "asc" as const },
      take: 200,
      select: {
        id: true,
        parentId: true,
        authorId: true,
        text: true,
        gifUrl: true,
        isEdited: true,
        createdAt: true,
        author: { select: { name: true, nickname: true, role: true, userType: true, trustScore: true, fotoProfil: true } },
        mentions: { select: { userId: true, user: { select: { name: true, nickname: true, username: true } } } },
        _count: { select: { likes: true } },
        likes: { where: { userId: viewerId }, select: { id: true }, take: 1 },
      },
    },
  };
}

export async function getFeed(): Promise<FeedPost[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const rows = await prisma.forumPost.findMany({
    where: publicAuthorWhere, orderBy: { createdAt: "desc" }, take: 100,
    select: buildPostSelect(user.id, true),
  });
  return rows.map((row) => mapPostWithViewer(row, user.id));
}

export async function searchPosts(query: string): Promise<FeedPost[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const normalized = query.trim().slice(0, 80);
  if (!normalized) return [];
  const hashtag = normalizeHashtagQuery(normalized);
  const rows = await prisma.forumPost.findMany({
    where: {
      AND: [
        publicAuthorWhere,
        hashtag ? { text: { contains: `#${hashtag}`, mode: "insensitive" } } : { text: { contains: normalized, mode: "insensitive" } },
      ],
    },
    orderBy: { createdAt: "desc" }, take: 50,
    select: buildPostSelect(user.id, true),
  });
  return rows.map((row) => mapPostWithViewer(row, user.id));
}

export async function getLikedPosts(): Promise<FeedPost[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const rows = await prisma.forumPost.findMany({
    where: {
      AND: [
        { likes: { some: { userId: user.id } } },
        visibleAuthorWhere(user.id),
      ],
    },
    orderBy: { createdAt: "desc" }, take: 100,
    select: buildPostSelect(user.id),
  });
  return rows.map((row) => mapPostWithViewer(row, user.id));
}

export async function getPostsByAuthor(authorId: number): Promise<FeedPost[]> {
  const viewer = await getCurrentUser();
  if (!viewer) return [];
  const rows = await prisma.forumPost.findMany({
    where: {
      AND: [
        { authorId },
        visibleAuthorWhere(viewer.id),
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: buildPostSelect(viewer.id),
  });
  return rows.map((row) => mapPostWithViewer(row, viewer.id));
}

export async function getLikedPostsByUser(userId: number): Promise<FeedPost[]> {
  const viewer = await getCurrentUser();
  if (!viewer) return [];
  if (userId !== viewer.id) {
    const target = await prisma.user.findUnique({ where: { id: userId }, select: { isProfilePrivate: true } });
    if (!target || target.isProfilePrivate) return [];
  }
  const rows = await prisma.forumPost.findMany({
    where: {
      AND: [
        { likes: { some: { userId } } },
        visibleAuthorWhere(viewer.id),
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: buildPostSelect(viewer.id),
  });
  return rows.map((row) => mapPostWithViewer(row, viewer.id));
}

export async function getRepliesByAuthor(authorId: number): Promise<{ id: number; postId: number; text: string; gifUrl: string | null; createdAt: Date; post: { id: number; text: string; author: { name: string; nickname: string | null } } }[]> {
  const viewer = await getCurrentUser();
  if (!viewer) return [];
  if (authorId !== viewer.id) {
    const target = await prisma.user.findUnique({ where: { id: authorId }, select: { isProfilePrivate: true } });
    if (!target || target.isProfilePrivate) return [];
  }
  return prisma.forumComment.findMany({
    where: {
      authorId,
      post: visibleAuthorWhere(viewer.id),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      postId: true,
      text: true,
      gifUrl: true,
      createdAt: true,
      post: { select: { id: true, text: true, author: { select: { name: true, nickname: true } } } },
    },
  });
}

export async function getPostById(postId: number): Promise<FeedPost | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const post = await prisma.forumPost.findUnique({
    where: { id: postId }, select: buildPostSelect(user.id),
  });
  if (!post) return null;
  if (post.authorId !== user.id && post.author.isProfilePrivate) return null;
  return mapPostWithViewer(post, user.id);
}

/** Fetch a post shaped for WebSocket broadcast with viewer-neutral like state. */
export async function getPostByIdForBroadcast(postId: number): Promise<FeedPost | null> {
  const post = await prisma.forumPost.findUnique({
    where: { id: postId },
    select: buildPostSelect(-1),
  });
  return post ? mapPost(post) : null;
}
