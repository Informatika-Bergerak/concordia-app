"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import type { FeedComment } from "./types";
<<<<<<< HEAD
import { isThreadEngagementEligible, rewardEngagementMilestones, reverseInvalidEngagementMilestones } from "@/modules/trust/engagement-xp";
import { rewardThreadXp } from "@/modules/trust/thread-xp";
import { commentIdSchema, createCommentSchema, createPostSchema, postIdSchema } from "./schemas";
=======
import { commentIdSchema, createCommentSchema, createPostSchema, editCommentSchema, editPostSchema, postIdSchema } from "./schemas";
>>>>>>> 2a3da76 (feat: tambah komponen edit report postingan)
import { getDisplayName } from "@/lib/users/display-name";

export type ForumActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export async function createPostAction(input: unknown): Promise<ForumActionResult<{ id: number }>> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = createPostSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Postingan tidak valid" };

  const { text, mentionUserIds, image, audio, location, latitude, longitude, event, poll } = parsed.data;
  const uniqueMentionIds = [...new Set(mentionUserIds)];
  const mentionedUsers = uniqueMentionIds.length
    ? await prisma.user.findMany({ where: { id: { in: uniqueMentionIds, not: user.id }, isActive: true }, select: { id: true } })
    : [];
  if (mentionedUsers.length !== uniqueMentionIds.length) return { ok: false, error: "Pengguna yang ditag tidak valid" };

  const cloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  for (const media of [image, audio]) {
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
    : undefined;
  const audioData = audio
    ? {
        url: audio.url,
        publicId: audio.publicId,
        format: audio.format,
        bytes: audio.bytes,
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
          audios: audioData ? { create: audioData } : undefined,
          poll: poll ? { create: { question: poll.question, options: { create: poll.options.map((text) => ({ text })) } } } : undefined,
        },
        select: { id: true },
      });
      await rewardThreadXp(tx, user.id, created.id);
      return created;
    });
    revalidatePath("/beranda");
    return { ok: true, id: post.id };
  } catch (error) {
    console.error("[forum] Gagal membuat postingan:", (error as Error).message);
    return { ok: false, error: "Gagal menyimpan postingan, coba lagi" };
  }
}

export async function deletePostAction(input: unknown): Promise<ForumActionResult> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = postIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Postingan tidak valid" };
  const post = await prisma.forumPost.findUnique({ where: { id: parsed.data.postId }, select: { id: true, authorId: true } });
  if (!post) return { ok: false, error: "Postingan tidak ditemukan" };
  const allowed = post.authorId === user.id || user.role === "MODERATOR" || user.role === "ADMIN";
  if (!allowed) return { ok: false, error: "Anda tidak memiliki izin menghapus postingan ini" };
  try {
    await prisma.forumPost.delete({ where: { id: post.id } });
    revalidatePath("/beranda");
    revalidatePath("/search");
    revalidatePath("/disukai");
    return { ok: true };
  } catch (error) {
    console.error("[forum] Gagal menghapus postingan:", (error as Error).message);
    return { ok: false, error: "Gagal menghapus postingan, coba lagi" };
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
  try {
    ({ liked, count } = await prisma.$transaction(async (tx) => {
      const post = await tx.forumPost.findUnique({ where: { id: postId }, select: { id: true } });
      if (!post) throw new Error("NOT_FOUND");
      if (existing) {
        await tx.forumPostLike.delete({ where: { id: existing.id } });
        await reverseInvalidEngagementMilestones(tx, postId, "LIKE");
      } else {
        const trustEligible = await isThreadEngagementEligible(tx, postId);
        await tx.forumPostLike.create({ data: { postId, userId: user.id, trustEligible } });
        await rewardEngagementMilestones(tx, postId, "LIKE");
      }
      return { liked: !existing, count: await tx.forumPostLike.count({ where: { postId } }) };
    }));
  } catch (error) {
    if ((error as Error).message === "NOT_FOUND") return { ok: false, error: "Postingan tidak ditemukan" };
    console.error("[forum] Gagal memperbarui like:", (error as Error).message);
    return { ok: false, error: "Gagal memperbarui like, coba lagi" };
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
    select: { id: true, authorId: true, postId: true },
  });
  if (!comment) return { ok: false, error: "Komentar tidak ditemukan" };

  const allowed = comment.authorId === user.id || user.role === "MODERATOR" || user.role === "ADMIN";
  if (!allowed) return { ok: false, error: "Anda tidak memiliki izin menghapus komentar ini" };

  try {
    await prisma.$transaction(async (tx) => {
      await tx.forumComment.delete({ where: { id: comment.id } });
      await reverseInvalidEngagementMilestones(tx, comment.postId, "COMMENT");
    });
    revalidatePath("/beranda");
    revalidatePath("/search");
    revalidatePath("/disukai");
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
  const { postId, text, parentId, mentionUserIds } = parsed.data;

  const post = await prisma.forumPost.findUnique({ where: { id: postId }, select: { id: true } });
  if (!post) return { ok: false, error: "Postingan tidak ditemukan" };

  if (parentId) {
    const parent = await prisma.forumComment.findUnique({ where: { id: parentId }, select: { id: true, postId: true } });
    if (!parent || parent.postId !== postId) return { ok: false, error: "Komentar induk tidak valid" };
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
          trustEligible,
          mentions: uniqueMentionIds.length ? { create: uniqueMentionIds.map((userId) => ({ userId })) } : undefined,
        },
        select: {
          id: true,
          parentId: true,
          text: true,
          createdAt: true,
          author: { select: { name: true, nickname: true, role: true, userType: true, trustScore: true } },
          mentions: { select: { userId: true, user: { select: { name: true, nickname: true, username: true } } } },
        },
      });
      await rewardEngagementMilestones(tx, postId, "COMMENT");
      return { comment: created, count: await tx.forumComment.count({ where: { postId } }) };
    });
    const seconds = Math.max(0, Math.floor((Date.now() - comment.createdAt.getTime()) / 1000));
    const timeAgo = seconds < 60
      ? "baru saja"
      : seconds < 3600
        ? `${Math.floor(seconds / 60)} menit yang lalu`
        : seconds < 86400
          ? `${Math.floor(seconds / 3600)} jam yang lalu`
          : `${Math.floor(seconds / 86400)} hari yang lalu`;
    revalidatePath("/beranda");
    return {
      ok: true,
      id: comment.id,
      count,
      comment: {
        id: String(comment.id),
        parentId: comment.parentId === null ? null : String(comment.parentId),
        authorId: user.id,
        authorName: getDisplayName(comment.author.nickname, comment.author.name),
        authorRole: comment.author.role,
        authorType: comment.author.userType,
        authorTrustScore: comment.author.trustScore,
        timeAgo,
        text: comment.text,
        isEdited: false,
        mentions: comment.mentions.map((mention) => ({
          userId: mention.userId,
          name: getDisplayName(mention.user.nickname, mention.user.name),
          username: mention.user.username,
        })),
        replies: [],
      },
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
  const post = await prisma.forumPost.findUnique({ where: { id: postId }, select: { id: true, authorId: true } });
  if (!post) return { ok: false, error: "Postingan tidak ditemukan" };
  if (post.authorId !== user.id) return { ok: false, error: "Anda hanya bisa mengedit postingan sendiri" };

  try {
    await prisma.forumPost.update({ where: { id: post.id }, data: { text, isEdited: true } });
    revalidatePath("/beranda");
    revalidatePath("/search");
    revalidatePath("/disukai");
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
  const comment = await prisma.forumComment.findUnique({ where: { id: commentId }, select: { id: true, authorId: true } });
  if (!comment) return { ok: false, error: "Komentar tidak ditemukan" };
  if (comment.authorId !== user.id) return { ok: false, error: "Anda hanya bisa mengedit komentar sendiri" };

  try {
    const updated = await prisma.forumComment.update({ where: { id: comment.id }, data: { text, isEdited: true }, select: { text: true } });
    revalidatePath("/beranda");
    revalidatePath("/search");
    revalidatePath("/disukai");
    return { ok: true, text: updated.text };
  } catch (error) {
    console.error("[forum] Gagal mengedit komentar:", (error as Error).message);
    return { ok: false, error: "Gagal menyimpan perubahan, coba lagi" };
  }
}
