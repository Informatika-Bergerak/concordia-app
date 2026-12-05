"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { type ActionResult, collectFieldErrors, errorCode, INVALID_REQUEST, NOT_FOUND } from "./action-result";
import { emitCommentEvent, emitListingSaved } from "./realtime";
import { canDeleteComment, canUseMarketplace, canViewListing, commentReplyBlockReason } from "./rules";
import { addCommentSchema, deleteCommentSchema, removeRecentViewSchema, setListingSavedSchema } from "./schemas";

const listingGate = { id: true, slug: true, sellerId: true, isActive: true } as const;

function revalidateEngagement(slug: string) {
  revalidatePath(`/marketplace/${slug}`);
  revalidatePath(`/marketplace/jual/${slug}`);
}

const ADMIN_BLOCKED = "Admin tidak memakai Marketplace";

// Menyimpan atau membatalkan simpan. Idempoten: mengirim `saved: true` dua kali tidak membuat dua baris.
export async function setListingSavedAction(input: unknown): Promise<ActionResult<{ saved: boolean }>> {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  if (!canUseMarketplace(user.role)) return { ok: false, error: ADMIN_BLOCKED };

  const parsed = setListingSavedSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: INVALID_REQUEST };
  const { listingId, saved } = parsed.data;

  const listing = await prisma.listing.findUnique({ where: { id: listingId }, select: listingGate });
  if (!listing || !canViewListing(user, listing)) return { ok: false, error: NOT_FOUND };

  try {
    if (saved) {
      await prisma.listingSave.upsert({
        where: { listingId_userId: { listingId, userId: user.id } },
        create: { listingId, userId: user.id },
        update: {},
      });
    } else {
      await prisma.listingSave.deleteMany({ where: { listingId, userId: user.id } });
    }
  } catch (error) {
    console.error("[marketplace] Gagal mengubah simpanan:", (error as Error).message);
    return { ok: false, error: "Gagal menyimpan, coba lagi" };
  }

  revalidatePath("/marketplace/beli");
  revalidateEngagement(listing.slug);
  emitListingSaved(listing);
  return { ok: true, saved };
}

// Komentar baru, atau balasan (parentId) yang hanya boleh dari penjual untuk komentar tingkat atas.
export async function addCommentAction(input: unknown): Promise<ActionResult<{ id: number }>> {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  if (!canUseMarketplace(user.role)) return { ok: false, error: ADMIN_BLOCKED };

  const parsed = addCommentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message, fieldErrors: collectFieldErrors(parsed.error.issues) };
  }
  const { listingId, parentId, text } = parsed.data;

  const listing = await prisma.listing.findUnique({ where: { id: listingId }, select: listingGate });
  if (!listing || !canViewListing(user, listing)) return { ok: false, error: NOT_FOUND };

  if (parentId !== undefined) {
    const parent = await prisma.listingComment.findUnique({
      where: { id: parentId },
      select: { id: true, parentId: true, listingId: true },
    });
    if (!parent) return { ok: false, error: "Komentar tidak ditemukan" };
    const blocked = commentReplyBlockReason(user.id, listing, parent, listingId);
    if (blocked) return { ok: false, error: blocked };
  }

  try {
    const comment = await prisma.listingComment.create({
      data: { listingId, authorId: user.id, parentId: parentId ?? null, text },
      select: { id: true },
    });
    revalidateEngagement(listing.slug);
    emitCommentEvent(listing);
    return { ok: true, id: comment.id };
  } catch (error) {
    console.error("[marketplace] Gagal menambah komentar:", (error as Error).message);
    return { ok: false, error: "Gagal mengirim komentar, coba lagi" };
  }
}

// Penulis atau penjual tawaran boleh menghapus komentar; balasan ikut terhapus bersama komentar induknya.
export async function deleteCommentAction(input: unknown): Promise<ActionResult> {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  if (!canUseMarketplace(user.role)) return { ok: false, error: ADMIN_BLOCKED };

  const parsed = deleteCommentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: INVALID_REQUEST };

  const comment = await prisma.listingComment.findUnique({
    where: { id: parsed.data.commentId },
    select: { id: true, authorId: true, listing: { select: listingGate } },
  });
  if (!comment || !canViewListing(user, comment.listing)) return { ok: false, error: "Komentar tidak ditemukan" };
  if (!canDeleteComment(user.id, comment, comment.listing)) {
    return { ok: false, error: "Anda tidak dapat menghapus komentar ini" };
  }

  try {
    await prisma.listingComment.delete({ where: { id: comment.id } });
  } catch (error) {
    if (errorCode(error) === "P2025") return { ok: false, error: "Komentar tidak ditemukan" };
    console.error("[marketplace] Gagal menghapus komentar:", (error as Error).message);
    return { ok: false, error: "Gagal menghapus komentar, coba lagi" };
  }

  revalidateEngagement(comment.listing.slug);
  emitCommentEvent(comment.listing);
  return { ok: true };
}

// Riwayat dilihat bersifat pribadi: setiap pengguna hanya dapat menghapus miliknya sendiri.
export async function removeRecentViewAction(input: unknown): Promise<ActionResult> {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  if (!canUseMarketplace(user.role)) return { ok: false, error: ADMIN_BLOCKED };

  const parsed = removeRecentViewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: INVALID_REQUEST };

  try {
    await prisma.listingRecentView.deleteMany({ where: { userId: user.id, listingId: parsed.data.listingId } });
  } catch (error) {
    console.error("[marketplace] Gagal menghapus riwayat:", (error as Error).message);
    return { ok: false, error: "Gagal menghapus riwayat, coba lagi" };
  }
  revalidatePath("/marketplace/beli");
  return { ok: true };
}

export async function clearRecentViewsAction(): Promise<ActionResult> {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  if (!canUseMarketplace(user.role)) return { ok: false, error: ADMIN_BLOCKED };

  try {
    await prisma.listingRecentView.deleteMany({ where: { userId: user.id } });
  } catch (error) {
    console.error("[marketplace] Gagal mengosongkan riwayat:", (error as Error).message);
    return { ok: false, error: "Gagal menghapus riwayat, coba lagi" };
  }
  revalidatePath("/marketplace/beli");
  return { ok: true };
}
