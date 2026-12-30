"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/guards";
import { logAudit } from "@/lib/audit/log";
import { getRequestMeta } from "@/lib/audit/request-meta";
import { prisma } from "@/lib/db";
import type { FeedComment, PollVoter } from "./types";
import { isThreadEngagementEligible, rewardEngagementMilestones, reverseInvalidEngagementMilestones } from "@/modules/trust/engagement-xp";
import { rewardThreadXp } from "@/modules/trust/thread-xp";
import { commentIdSchema, createCommentSchema, createPostSchema, editCommentSchema, editPostSchema, pollVoteSchema, postIdSchema } from "./schemas";
import { getDisplayName } from "@/lib/users/display-name";
import { parseHashtags } from "@/lib/forum/hashtags";
import { emitForumEvent } from "@/lib/realtime/forum-events";
import { getPostByIdForBroadcast } from "./queries";
import { createNotification } from "@/modules/notification/service";

export type ForumActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export async function createPostAction(input: unknown): Promise<ForumActionResult<{ id: number; isPrivate?: boolean }>> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = createPostSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Postingan tidak valid" };

  const { text, mentionUserIds, image, video, gif, location, latitude, longitude, event, poll } = parsed.data;
  const uniqueMentionIds = [...new Set(mentionUserIds)];
  const mentionedUsers = uniqueMentionIds.length
    ? await prisma.user.findMany({ where: { id: { in: uniqueMentionIds, not: user.id }, isActive: true }, select: { id: true } })
    : [];
  if (mentionedUsers.length !== uniqueMentionIds.length) return { ok: false, error: "Pengguna yang ditag tidak valid" };

  const cloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  for (const media of [image, video]) {
    if (media && cloud && !media.url.startsWith(`https://res.cloudinary.com/${cloud}/`)) {
      return { ok: false, error: "Media postingan tidak valid" };
    }
  }

  // Hanya simpan kolom yang dimiliki model forum. `resourceType` adalah
  // metadata respons upload dan tidak termasuk kolom ForumPostImage/Audio.
  const imageData = image
    ? {
        url: image.url,
        publicId: image.publicId,
        format: image.format,
        bytes: image.bytes,
        width: image.width,
        height: image.height,
      }
    : gif
      ? {
          url: gif.url,
          publicId: `giphy:${gif.id}:${crypto.randomUUID()}`,
          format: "gif",
          width: gif.width,
          height: gif.height,
        }
      : undefined;
  const videoData = video
    ? {
        url: video.url,
        publicId: video.publicId,
        format: video.format,
        bytes: video.bytes,
        width: video.width,
        height: video.height,
      }
    : undefined;

  try {
    const post = await prisma.$transaction(async (tx) => {
      const created = await tx.forumPost.create({
        data: {
          text,
          authorId: user.id,
          mentions: uniqueMentionIds.length ? { create: uniqueMentionIds.map((userId) => ({ userId })) } : undefined,
          locationLabel: location?.label || null,
          locationUrl: location?.url || null,
          latitude: latitude ?? null,
          longitude: longitude ?? null,
          eventTitle: event?.title || null,
          eventDate: event?.date || null,
          eventTime: event?.time || null,
          eventLocation: event?.location || null,
          eventUrl: event?.url || null,
          images: imageData ? { create: imageData } : undefined,
          videos: videoData ? { create: videoData } : undefined,
          poll: poll ? { create: { question: poll.question, options: { create: poll.options.map((text) => ({ text })) } } } : undefined,
        },
        select: { id: true },
      });
      await rewardThreadXp(tx, user.id, created.id);
      return created;
    });
    const requestMeta = await getRequestMeta();
    await logAudit({
      action: "FORUM_POST_CREATED",
      actor: user,
      ...requestMeta,
      metadata: { postId: post.id, hasImage: Boolean(image), hasVideo: Boolean(video), hasGif: Boolean(gif) },
    });
    if (!user.isProfilePrivate) {
      const broadcastPost = await getPostByIdForBroadcast(post.id);
      if (broadcastPost) {
        emitForumEvent({ type: "post:created", post: broadcastPost });
      }
    }
    await Promise.all(uniqueMentionIds.map((recipientId) => createNotification({
      recipientId,
      kind: "forum.mention",
      title: "Anda ditandai dalam postingan",
      body: `${user.name} menandai Anda dalam sebuah postingan.`,
      href: `/beranda/post/${post.id}`,
    })));
    revalidatePath("/beranda");
    revalidatePath("/profil");
    return { ok: true, id: post.id, isPrivate: user.isProfilePrivate };
  } catch (error) {
    console.error("[forum] Gagal membuat postingan:", (error as Error).message);
    return { ok: false, error: "Gagal menyimpan postingan, coba lagi" };
  }
}

export async function deletePostAction(input: unknown): Promise<ForumActionResult> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = postIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Postingan tidak valid" };
  const post = await prisma.forumPost.findUnique({
    where: { id: parsed.data.postId },
    select: { id: true, authorId: true, author: { select: { isProfilePrivate: true } } },
  });
  if (!post) return { ok: false, error: "Postingan tidak ditemukan" };
  const allowed = post.authorId === user.id || user.role === "MODERATOR" || user.role === "ADMIN";
  if (!allowed) return { ok: false, error: "Anda tidak memiliki izin menghapus postingan ini" };
  try {
    await prisma.forumPost.delete({ where: { id: post.id } });
    emitForumEvent(
      { type: "post:deleted", postId: String(post.id) },
      post.author.isProfilePrivate ? { targetUserId: post.authorId } : undefined,
    );
    revalidatePath("/beranda");
    revalidatePath("/search");
    revalidatePath("/disukai");
    revalidatePath("/profil");
    return { ok: true };
  } catch (error) {
    console.error("[forum] Gagal menghapus postingan:", (error as Error).message);
    return { ok: false, error: "Gagal menghapus postingan, coba lagi" };
  }
}

export async function voteForumPollAction(
  input: unknown,
): Promise<ForumActionResult<{ optionId: number; counts: { optionId: number; votes: number }[]; voters: PollVoter[] }>> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = pollVoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Pilihan polling tidak valid" };
  const { pollId, optionId } = parsed.data;

  try {
    const { postId, counts, voters } = await prisma.$transaction(async (tx) => {
      const poll = await tx.forumPoll.findUnique({
        where: { id: pollId },
        select: {
          id: true,
          postId: true,
          post: { select: { authorId: true, author: { select: { isProfilePrivate: true } } } },
          options: { select: { id: true } },
        },
      });
      if (!poll || (poll.post.author.isProfilePrivate && poll.post.authorId !== user.id) || !poll.options.some((option) => option.id === optionId)) {
        throw new Error("INVALID_POLL");
      }

      await tx.forumPollVote.upsert({
        where: { pollId_userId: { pollId, userId: user.id } },
        create: { pollId, optionId, userId: user.id },
        update: { optionId },
      });

      const [grouped, voteRows] = await Promise.all([
        tx.forumPollVote.groupBy({
          by: ["optionId"],
          where: { pollId },
          _count: { optionId: true },
        }),
        tx.forumPollVote.findMany({
          where: { pollId },
          orderBy: { createdAt: "desc" },
          select: {
            user: { select: { id: true, name: true, nickname: true, fotoProfil: true } },
          },
        }),
      ]);

      return {
        postId: poll.postId,
        counts: grouped.map((item) => ({ optionId: item.optionId, votes: item._count.optionId })),
        voters: voteRows.map((row) => ({
          id: row.user.id,
          name: getDisplayName(row.user.nickname, row.user.name),
          photo: row.user.fotoProfil,
        })),
      };
    });

    emitForumEvent({
      type: "poll:voted",
      postId: String(postId),
      pollId: String(pollId),
      counts: counts.map((item) => ({ optionId: String(item.optionId), votes: item.votes })),
      voters,
    });
    revalidatePath("/beranda");
    return { ok: true, optionId, counts, voters };
  } catch (error) {
    if ((error as Error).message === "INVALID_POLL") return { ok: false, error: "Polling tidak ditemukan" };
    console.error("[forum] Gagal menyimpan vote polling:", (error as Error).message);
    return { ok: false, error: "Gagal menyimpan pilihan polling" };
  }
}

export async function togglePostLikeAction(input: unknown): Promise<ForumActionResult<{ liked: boolean; count: number }>> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = postIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Postingan tidak valid" };
  const { postId } = parsed.data;

  const existing = await prisma.forumPostLike.findUnique({ where: { postId_userId: { postId, userId: user.id } }, select: { id: true } });
  let liked: boolean;
  let count: number;
  let targetUserId: number | undefined;
  let postAuthorId: number;
  try {
    ({ liked, count, targetUserId, postAuthorId } = await prisma.$transaction(async (tx) => {
      const post = await tx.forumPost.findUnique({
        where: { id: postId },
        select: { id: true, authorId: true, author: { select: { isProfilePrivate: true } } },
      });
      if (!post || (post.author.isProfilePrivate && post.authorId !== user.id)) throw new Error("NOT_FOUND");
      if (existing) {
        await tx.forumPostLike.delete({ where: { id: existing.id } });
        await reverseInvalidEngagementMilestones(tx, postId, "LIKE");
      } else {
        const trustEligible = await isThreadEngagementEligible(tx, postId);
        await tx.forumPostLike.create({ data: { postId, userId: user.id, trustEligible } });
        await rewardEngagementMilestones(tx, postId, "LIKE");
      }
      return {
        liked: !existing,
        count: await tx.forumPostLike.count({ where: { postId } }),
        postAuthorId: post.authorId,
        targetUserId: post.author.isProfilePrivate ? post.authorId : undefined,
      };
    }));
  } catch (error) {
    if ((error as Error).message === "NOT_FOUND") return { ok: false, error: "Postingan tidak ditemukan" };
    console.error("[forum] Gagal memperbarui like:", (error as Error).message);
    return { ok: false, error: "Gagal memperbarui like, coba lagi" };
  }
  emitForumEvent({
    type: "post:liked",
    postId: String(postId),
    count,
    actorId: user.id,
    liked,
  }, targetUserId !== undefined ? { targetUserId } : undefined);
  if (liked) {
    const requestMeta = await getRequestMeta();
    await logAudit({ action: "FORUM_POST_LIKED", actor: user, ...requestMeta, metadata: { postId } });
  }
  if (liked && postAuthorId !== user.id) {
    await createNotification({
      recipientId: postAuthorId,
      kind: "forum.postLike",
      title: "Postingan Anda disukai",
      body: `${user.name} menyukai postingan Anda.`,
      href: `/beranda/post/${postId}`,
    });
  }
  revalidatePath("/beranda");
  return { ok: true, liked, count };
}

export async function deleteCommentAction(input: unknown): Promise<ForumActionResult> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = commentIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Komentar tidak valid" };

  const comment = await prisma.forumComment.findUnique({
    where: { id: parsed.data.commentId },
    select: {
      id: true,
      authorId: true,
      postId: true,
      author: { select: { isProfilePrivate: true } },
      post: { select: { authorId: true, author: { select: { isProfilePrivate: true } } } },
    },
  });
  if (!comment || (comment.post.author.isProfilePrivate && comment.post.authorId !== user.id)) {
    return { ok: false, error: "Komentar tidak ditemukan" };
  }

  const allowed = comment.authorId === user.id || user.role === "MODERATOR" || user.role === "ADMIN";
  if (!allowed) return { ok: false, error: "Anda tidak memiliki izin menghapus komentar ini" };

  try {
    const count = await prisma.$transaction(async (tx) => {
      await tx.forumComment.delete({ where: { id: comment.id } });
      await reverseInvalidEngagementMilestones(tx, comment.postId, "COMMENT");
      return tx.forumComment.count({ where: { postId: comment.postId } });
    });
    const targetUserId = comment.post.author.isProfilePrivate
      ? comment.post.authorId
      : comment.author.isProfilePrivate
        ? comment.authorId
        : undefined;
    emitForumEvent({
      type: "comment:deleted",
      postId: String(comment.postId),
      commentId: String(comment.id),
      count,
    }, targetUserId !== undefined ? { targetUserId } : undefined);
    revalidatePath("/beranda");
    revalidatePath("/search");
    revalidatePath("/disukai");
    revalidatePath("/profil");
    return { ok: true };
  } catch (error) {
    console.error("[forum] Gagal menghapus komentar:", (error as Error).message);
    return { ok: false, error: "Gagal menghapus komentar, coba lagi" };
  }
}

export async function createCommentAction(
  input: unknown,
): Promise<ForumActionResult<{ id: number; count: number; comment: FeedComment }>> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = createCommentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Komentar tidak valid" };
  const { postId, text, parentId, mentionUserIds, gif } = parsed.data;

  const cloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  if (gif && "publicId" in gif && cloud && !gif.url.startsWith(`https://res.cloudinary.com/${cloud}/`)) {
    return { ok: false, error: "GIF komentar tidak valid" };
  }

  const post = await prisma.forumPost.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true, author: { select: { isProfilePrivate: true } } },
  });
  if (!post || (post.author.isProfilePrivate && post.authorId !== user.id)) {
    return { ok: false, error: "Postingan tidak ditemukan" };
  }

  let parentAuthorId: number | null = null;
  if (parentId) {
    const parent = await prisma.forumComment.findUnique({
      where: { id: parentId },
      select: { id: true, postId: true, authorId: true, author: { select: { isProfilePrivate: true } } },
    });
    if (!parent || parent.postId !== postId || (parent.author.isProfilePrivate && parent.authorId !== user.id)) {
      return { ok: false, error: "Komentar induk tidak valid" };
    }
    parentAuthorId = parent.authorId;
  }

  const uniqueMentionIds = [...new Set(mentionUserIds)];
  const mentionedUsers = uniqueMentionIds.length
    ? await prisma.user.findMany({ where: { id: { in: uniqueMentionIds, not: user.id }, isActive: true }, select: { id: true } })
    : [];
  if (mentionedUsers.length !== uniqueMentionIds.length) return { ok: false, error: "Pengguna yang ditag tidak valid" };

  try {
    const { comment, count } = await prisma.$transaction(async (tx) => {
      const trustEligible = await isThreadEngagementEligible(tx, postId);
      const created = await tx.forumComment.create({
        data: {
          postId,
          authorId: user.id,
          parentId: parentId ?? null,
          text,
          gifUrl: gif?.url ?? null,
          trustEligible,
          mentions: uniqueMentionIds.length ? { create: uniqueMentionIds.map((userId) => ({ userId })) } : undefined,
        },
        select: {
          id: true,
          parentId: true,
          text: true,
          gifUrl: true,
          createdAt: true,
          author: { select: { name: true, nickname: true, role: true, userType: true, trustScore: true, fotoProfil: true } },
          mentions: { select: { userId: true, user: { select: { name: true, nickname: true, username: true } } } },
        },
      });
      await rewardEngagementMilestones(tx, postId, "COMMENT");
      return { comment: created, count: await tx.forumComment.count({ where: { postId } }) };
    });
    const requestMeta = await getRequestMeta();
    await logAudit({
      action: "FORUM_COMMENT_CREATED",
      actor: user,
      ...requestMeta,
      metadata: { postId, commentId: comment.id, hasGif: Boolean(gif) },
    });
    const seconds = Math.max(0, Math.floor((Date.now() - comment.createdAt.getTime()) / 1000));
    const timeAgo = seconds < 60
      ? "baru saja"
      : seconds < 3600
        ? `${Math.floor(seconds / 60)} menit yang lalu`
        : seconds < 86400
          ? `${Math.floor(seconds / 3600)} jam yang lalu`
          : `${Math.floor(seconds / 86400)} hari yang lalu`;
    const feedComment: FeedComment = {
      id: String(comment.id),
      parentId: comment.parentId === null ? null : String(comment.parentId),
      authorId: user.id,
      authorName: getDisplayName(comment.author.nickname, comment.author.name),
      authorPhoto: comment.author.fotoProfil,
      authorRole: comment.author.role,
      authorType: comment.author.userType,
      authorTrustScore: comment.author.trustScore,
      timeAgo,
      text: comment.text,
      gifUrl: comment.gifUrl ?? undefined,
      isEdited: false,
      likes: 0,
      likedByViewer: false,
      mentions: comment.mentions.map((mention) => ({
        userId: mention.userId,
        name: getDisplayName(mention.user.nickname, mention.user.name),
        username: mention.user.username,
      })),
      replies: [],
    };
    const targetUserId = post.author.isProfilePrivate
      ? post.authorId
      : user.isProfilePrivate
        ? user.id
        : undefined;
    emitForumEvent({
      type: "comment:created",
      postId: String(postId),
      count,
      comment: feedComment,
    }, targetUserId !== undefined ? { targetUserId } : undefined);
    const recipients = new Map<number, { kind: string; title: string; body: string }>();
    if (post.authorId !== user.id) recipients.set(post.authorId, {
      kind: "forum.comment", title: "Komentar baru pada postingan Anda", body: `${user.name} mengomentari postingan Anda.`,
    });
    if (parentAuthorId !== null && parentAuthorId !== user.id) recipients.set(parentAuthorId, {
      kind: "forum.reply", title: "Balasan komentar baru", body: `${user.name} membalas komentar Anda.`,
    });
    for (const recipientId of uniqueMentionIds) {
      if (recipientId !== user.id) recipients.set(recipientId, {
        kind: "forum.mention", title: "Anda ditandai dalam komentar", body: `${user.name} menandai Anda dalam sebuah komentar.`,
      });
    }
    await Promise.all([...recipients].map(([recipientId, notification]) => createNotification({
      recipientId, ...notification, href: `/beranda/post/${postId}`,
    })));
    revalidatePath("/beranda");
    revalidatePath("/profil");
    return {
      ok: true,
      id: comment.id,
      count,
      comment: feedComment,
    };
  } catch (error) {
    console.error("[forum] Gagal membuat komentar:", (error as Error).message);
    return { ok: false, error: "Gagal menyimpan komentar, coba lagi" };
  }
}

export async function editPostAction(input: unknown): Promise<ForumActionResult> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = editPostSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Data tidak valid" };

  const { postId, text } = parsed.data;
  const post = await prisma.forumPost.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true, author: { select: { isProfilePrivate: true } } },
  });
  if (!post) return { ok: false, error: "Postingan tidak ditemukan" };
  if (post.authorId !== user.id) return { ok: false, error: "Anda hanya bisa mengedit postingan sendiri" };

  try {
    await prisma.forumPost.update({ where: { id: post.id }, data: { text, isEdited: true } });
    emitForumEvent({
      type: "post:updated",
      postId: String(post.id),
      text,
      hashtags: parseHashtags(text).map((hashtag) => hashtag.value),
      isEdited: true,
    }, post.author.isProfilePrivate ? { targetUserId: post.authorId } : undefined);
    revalidatePath("/beranda");
    revalidatePath("/search");
    revalidatePath("/disukai");
    revalidatePath("/profil");
    return { ok: true };
  } catch (error) {
    console.error("[forum] Gagal mengedit postingan:", (error as Error).message);
    return { ok: false, error: "Gagal menyimpan perubahan, coba lagi" };
  }
}

export async function editCommentAction(input: unknown): Promise<ForumActionResult<{ text: string }>> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = editCommentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Data tidak valid" };

  const { commentId, text } = parsed.data;
  const comment = await prisma.forumComment.findUnique({
    where: { id: commentId },
    select: {
      id: true,
      authorId: true,
      postId: true,
      gifUrl: true,
      author: { select: { isProfilePrivate: true } },
      post: { select: { authorId: true, author: { select: { isProfilePrivate: true } } } },
    },
  });
  if (!comment) return { ok: false, error: "Komentar tidak ditemukan" };
  if (comment.authorId !== user.id) return { ok: false, error: "Anda hanya bisa mengedit komentar sendiri" };
  if (!text && !comment.gifUrl) return { ok: false, error: "Komentar tidak boleh kosong." };

  try {
    const updated = await prisma.forumComment.update({ where: { id: comment.id }, data: { text, isEdited: true }, select: { text: true } });
    const targetUserId = comment.post.author.isProfilePrivate
      ? comment.post.authorId
      : comment.author.isProfilePrivate
        ? comment.authorId
        : undefined;
    emitForumEvent({
      type: "comment:updated",
      postId: String(comment.postId),
      commentId: String(comment.id),
      text: updated.text,
      isEdited: true,
    }, targetUserId !== undefined ? { targetUserId } : undefined);
    revalidatePath("/beranda");
    revalidatePath("/search");
    revalidatePath("/disukai");
    revalidatePath("/profil");
    return { ok: true, text: updated.text };
  } catch (error) {
    console.error("[forum] Gagal mengedit komentar:", (error as Error).message);
    return { ok: false, error: "Gagal menyimpan perubahan, coba lagi" };
  }
}

export async function toggleCommentLikeAction(
  input: unknown,
): Promise<ForumActionResult<{ liked: boolean; count: number }>> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = commentIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Komentar tidak valid" };
  const { commentId } = parsed.data;

  let liked: boolean;
  let count: number;
  let postId: number;
  let commentAuthorId: number;
  let targetUserId: number | undefined;
  try {
    ({ liked, count, postId, commentAuthorId, targetUserId } = await prisma.$transaction(async (tx) => {
      const comment = await tx.forumComment.findUnique({
        where: { id: commentId },
        select: {
          id: true,
          postId: true,
          authorId: true,
          author: { select: { isProfilePrivate: true } },
          post: { select: { authorId: true, author: { select: { isProfilePrivate: true } } } },
        },
      });
      if (
        !comment ||
        (comment.post.author.isProfilePrivate && comment.post.authorId !== user.id) ||
        (comment.author.isProfilePrivate && comment.authorId !== user.id)
      ) {
        throw new Error("NOT_FOUND");
      }
      const existing = await tx.forumCommentLike.findUnique({
        where: { commentId_userId: { commentId, userId: user.id } },
        select: { id: true },
      });
      if (existing) {
        await tx.forumCommentLike.delete({ where: { id: existing.id } });
      } else {
        await tx.forumCommentLike.create({ data: { commentId, userId: user.id } });
      }
      return {
        liked: !existing,
        count: await tx.forumCommentLike.count({ where: { commentId } }),
        postId: comment.postId,
        commentAuthorId: comment.authorId,
        targetUserId: comment.post.author.isProfilePrivate
          ? comment.post.authorId
          : comment.author.isProfilePrivate
            ? comment.authorId
            : undefined,
      };
    }));
  } catch (error) {
    if ((error as Error).message === "NOT_FOUND") return { ok: false, error: "Komentar tidak ditemukan" };
    console.error("[forum] Gagal memperbarui like komentar:", (error as Error).message);
    return { ok: false, error: "Gagal memperbarui like komentar, coba lagi" };
  }

  emitForumEvent({
    type: "comment:liked",
    postId: String(postId),
    commentId: String(commentId),
    count,
    actorId: user.id,
    liked,
  }, targetUserId !== undefined ? { targetUserId } : undefined);
  if (liked && commentAuthorId !== user.id) {
    await createNotification({
      recipientId: commentAuthorId,
      kind: "forum.commentLike",
      title: "Komentar Anda disukai",
      body: `${user.name} menyukai komentar Anda.`,
      href: `/beranda/post/${postId}`,
    });
  }
  revalidatePath("/beranda");
  return { ok: true, liked, count };
}
