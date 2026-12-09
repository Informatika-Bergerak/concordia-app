"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/guards";
import { deleteAsset } from "@/lib/cloudinary/upload";
import { logAudit } from "@/lib/audit/log";
import { getRequestMeta } from "@/lib/audit/request-meta";
import { prisma } from "@/lib/db";
import { type ActionResult, collectFieldErrors, errorCode, INVALID_REQUEST, NOT_FOUND } from "./action-result";
import { emitChatEvent, emitListingEvent } from "./realtime";
import { listingActivateBlockReason, listingCreateBlockReason, listingManageBlockReason, listingModerateBlockReason, normalizeCategoryOther } from "./rules";
import {
  createListingInputSchema,
  deleteListingSchema,
  setListingActiveSchema,
  setListingAvailabilitySchema,
  updateListingInputSchema,
} from "./schemas";
import { generateListingSlug } from "./slug";
import type { ListingAvailability } from "./types";

export type { ActionResult } from "./action-result";

const INVALID_PHOTO = "Foto tidak valid";

/** Bila nama cloud dikonfigurasi, foto harus berasal dari akun Cloudinary kita. */
function isTrustedPhoto(photo: { url: string }): boolean {
  const cloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  return !cloud || photo.url.startsWith(`https://res.cloudinary.com/${cloud}/`);
}

function revalidateListing(slug: string) {
  revalidatePath("/marketplace");
  revalidatePath(`/marketplace/${slug}`);
  revalidatePath("/marketplace/jual");
  revalidatePath(`/marketplace/jual/${slug}`);
}

/** Mencatat tindakan moderasi admin pada tawaran milik pengguna lain. Kegagalan mencatat tidak membatalkan aksi. */
async function auditListingModeration(
  action: "LISTING_HIDDEN" | "LISTING_RESTORED" | "LISTING_DELETED",
  admin: { id: number; username?: string },
  listing: { id: number; slug: string; seller?: { id: number; username: string } | null },
) {
  const meta = await getRequestMeta();
  await logAudit({
    action,
    actor: { id: admin.id, username: admin.username ?? "" },
    target: listing.seller ? { id: listing.seller.id, username: listing.seller.username } : null,
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: { listingId: listing.id, listingSlug: listing.slug },
  });
}

/** Menghapus berkas di Cloudinary setelah database berhasil diubah; kegagalan hanya dicatat. */
async function removeAssets(publicIds: string[]) {
  for (const publicId of publicIds) {
    try {
      await deleteAsset(publicId);
    } catch (error) {
      console.error("[marketplace] Gagal menghapus foto di Cloudinary:", (error as Error).message);
    }
  }
}

// Membuat tawaran baru. Penjual selalu pengguna yang sedang login; isian lain (sellerId, slug, id)
// dari browser diabaikan oleh skema. Admin tidak boleh (requireRole).
export async function createListingAction(
  input: unknown,
): Promise<ActionResult<{ id: number; slug: string }>> {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  const blocked = listingCreateBlockReason(user.role);
  if (blocked) return { ok: false, error: blocked };

  const parsed = createListingInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0].message,
      fieldErrors: collectFieldErrors(parsed.error.issues),
    };
  }
  const { photos, price, categoryOther, ...data } = parsed.data;
  if (!photos.every(isTrustedPhoto)) {
    return { ok: false, error: INVALID_PHOTO, fieldErrors: { photo: INVALID_PHOTO } };
  }

  try {
    // Slug dibuat acak; bila kebetulan bentrok (kunci unik), coba lagi dengan akhiran baru.
    let listing: { id: number; slug: string } | undefined;
    for (let attempt = 0; attempt < 3 && !listing; attempt++) {
      try {
        listing = await prisma.listing.create({
          data: {
            ...data,
            categoryOther: normalizeCategoryOther(data.category, categoryOther),
            price: BigInt(price),
            slug: generateListingSlug(data.title),
            sellerId: user.id,
            photos: {
              create: photos.map((photo, position) => ({
                url: photo.url,
                publicId: photo.publicId,
                format: photo.format,
                bytes: photo.bytes,
                width: photo.width,
                height: photo.height,
                position,
              })),
            },
          },
          select: { id: true, slug: true },
        });
      } catch (error) {
        if (errorCode(error) !== "P2002") throw error;
      }
    }
    if (!listing) throw new Error("Slug unik tidak dapat dibuat");

    revalidateListing(listing.slug);
    emitListingEvent({ slug: listing.slug, sellerId: user.id }, "created");
    return { ok: true, id: listing.id, slug: listing.slug };
  } catch (error) {
    console.error("[marketplace] Gagal membuat tawaran:", (error as Error).message);
    return { ok: false, error: "Gagal menyimpan tawaran, coba lagi" };
  }
}

// Mengubah tawaran milik sendiri. `photos` tidak dikirim berarti foto tetap; bila dikirim, itulah daftar
// akhir berurutan: foto lama yang disertakan dipertahankan (data tersimpan dipakai, bukan kiriman browser),
// yang tidak disertakan dihapus (berkasnya dihapus dari Cloudinary setelah database berhasil diubah),
// dan yang baru ditambahkan. Slug tidak pernah berubah.
export async function updateListingAction(
  input: unknown,
): Promise<ActionResult<{ id: number; slug: string }>> {
  const { user } = await requireRole(["USER", "MODERATOR"]);

  const parsed = updateListingInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0].message,
      fieldErrors: collectFieldErrors(parsed.error.issues),
    };
  }
  const { listingId, photos, price, categoryOther, ...data } = parsed.data;

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, slug: true, sellerId: true, isActive: true, photos: { select: { id: true, publicId: true } } },
  });
  // Tawaran nonaktif milik orang lain disembunyikan (tidak dibedakan dari yang tidak ada).
  if (!listing || (listing.sellerId !== user.id && !listing.isActive)) {
    return { ok: false, error: NOT_FOUND };
  }
  const blocked = listingManageBlockReason(user, listing);
  if (blocked) return { ok: false, error: blocked };

  const existing = new Map(listing.photos.map((p) => [p.publicId, p.id]));
  const added = photos?.filter((p) => !existing.has(p.publicId)) ?? [];
  if (!added.every(isTrustedPhoto)) {
    return { ok: false, error: INVALID_PHOTO, fieldErrors: { photo: INVALID_PHOTO } };
  }
  const keptIds = new Set(photos?.map((p) => p.publicId));
  const removed = photos ? listing.photos.filter((p) => !keptIds.has(p.publicId)) : [];

  try {
    await prisma.$transaction(async (tx) => {
      await tx.listing.update({
        where: { id: listingId },
        data: { ...data, categoryOther: normalizeCategoryOther(data.category, categoryOther), price: BigInt(price) },
      });
      if (!photos) return;
      if (removed.length > 0) {
        await tx.listingPhoto.deleteMany({ where: { id: { in: removed.map((p) => p.id) } } });
      }
      for (const [position, photo] of photos.entries()) {
        const id = existing.get(photo.publicId);
        if (id !== undefined) {
          await tx.listingPhoto.update({ where: { id }, data: { position }, select: { id: true } });
        } else {
          await tx.listingPhoto.create({
            data: {
              listingId,
              url: photo.url,
              publicId: photo.publicId,
              format: photo.format,
              bytes: photo.bytes,
              width: photo.width,
              height: photo.height,
              position,
            },
          });
        }
      }
    });
  } catch (error) {
    if (errorCode(error) === "P2025") return { ok: false, error: NOT_FOUND };
    if (errorCode(error) === "P2002") return { ok: false, error: INVALID_PHOTO, fieldErrors: { photo: INVALID_PHOTO } };
    console.error("[marketplace] Gagal memperbarui tawaran:", (error as Error).message);
    return { ok: false, error: "Gagal menyimpan perubahan, coba lagi" };
  }

  await removeAssets(removed.map((p) => p.publicId));

  revalidateListing(listing.slug);
  emitListingEvent(listing, "updated");
  return { ok: true, id: listing.id, slug: listing.slug };
}

// Mengaktifkan atau menonaktifkan tawaran ("Non-Aktifkan Produk" oleh penjual, atau sembunyikan/tampilkan oleh admin).
export async function setListingActiveAction(
  input: unknown,
): Promise<ActionResult<{ isActive: boolean }>> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);

  const parsed = setListingActiveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: INVALID_REQUEST };
  const { listingId, isActive } = parsed.data;

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, slug: true, sellerId: true, isActive: true, hiddenByAdminAt: true, seller: { select: { id: true, username: true } } },
  });
  if (!listing || (user.role !== "ADMIN" && listing.sellerId !== user.id && !listing.isActive)) {
    return { ok: false, error: NOT_FOUND };
  }
  const blocked = listingModerateBlockReason(user, listing) ?? listingActivateBlockReason(user, listing, isActive);
  if (blocked) return { ok: false, error: blocked };

  // Admin yang menyembunyikan menandai tawaran; admin yang menampilkan menghapus tandanya.
  const moderation = user.role === "ADMIN" ? { hiddenByAdminAt: isActive ? null : new Date() } : {};

  try {
    await prisma.listing.update({ where: { id: listingId }, data: { isActive, ...moderation } });
  } catch (error) {
    if (errorCode(error) === "P2025") return { ok: false, error: NOT_FOUND };
    console.error("[marketplace] Gagal mengubah status tawaran:", (error as Error).message);
    return { ok: false, error: "Gagal mengubah status tawaran, coba lagi" };
  }

  if (user.role === "ADMIN") await auditListingModeration(isActive ? "LISTING_RESTORED" : "LISTING_HIDDEN", user, listing);

  revalidateListing(listing.slug);
  emitListingEvent(listing, "status");
  return { ok: true, isActive };
}

// Menghapus tawaran milik sendiri (atau oleh admin) beserta fotonya (database dihapus lebih dulu, lalu Cloudinary).
export async function deleteListingAction(input: unknown): Promise<ActionResult> {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);

  const parsed = deleteListingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: INVALID_REQUEST };
  const { listingId } = parsed.data;

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, slug: true, sellerId: true, isActive: true, photos: { select: { publicId: true } }, seller: { select: { id: true, username: true } } },
  });
  if (!listing || (user.role !== "ADMIN" && listing.sellerId !== user.id && !listing.isActive)) {
    return { ok: false, error: NOT_FOUND };
  }
  const blocked = listingModerateBlockReason(user, listing);
  if (blocked) return { ok: false, error: blocked };

  try {
    await prisma.listing.delete({ where: { id: listingId } });
  } catch (error) {
    if (errorCode(error) === "P2025") return { ok: false, error: NOT_FOUND };
    console.error("[marketplace] Gagal menghapus tawaran:", (error as Error).message);
    return { ok: false, error: "Gagal menghapus tawaran, coba lagi" };
  }

  if (user.role === "ADMIN") await auditListingModeration("LISTING_DELETED", user, listing);
  await removeAssets(listing.photos.map((p) => p.publicId));

  revalidateListing(listing.slug);
  emitListingEvent(listing, "deleted");
  return { ok: true };
}

// Mengubah ketersediaan dengan satu ketukan (mis. "Tandai Terjual") tanpa membuka form edit.
export async function setListingAvailabilityAction(
  input: unknown,
): Promise<ActionResult<{ availability: ListingAvailability }>> {
  const { user } = await requireRole(["USER", "MODERATOR"]);

  const parsed = setListingAvailabilitySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: INVALID_REQUEST };
  const { listingId, availability } = parsed.data;

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, slug: true, sellerId: true, isActive: true, availability: true },
  });
  if (!listing || (listing.sellerId !== user.id && !listing.isActive)) {
    return { ok: false, error: NOT_FOUND };
  }
  const blocked = listingManageBlockReason(user, listing);
  if (blocked) return { ok: false, error: blocked };

  let notifiedConversations: { id: number; buyerId: number }[];
  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.listing.findUnique({
        where: { id: listingId },
        select: { availability: true },
      });
      if (!current) return null;
      if (current.availability === availability) return [];

      const updated = await tx.listing.updateMany({
        where: { id: listingId, availability: current.availability },
        data: { availability },
      });
      if (updated.count === 0 || availability !== "SOLD") return [];

      const conversations = await tx.listingConversation.findMany({
        where: { listingId },
        select: { id: true, buyerId: true },
      });
      if (conversations.length > 0) {
        const now = new Date();
        await tx.listingMessage.createMany({
          data: conversations.map(({ id }) => ({
            conversationId: id,
            senderId: listing.sellerId,
            kind: "TEXT",
            text: "Penjual menandai tawaran ini sebagai terjual.",
            isSystem: true,
          })),
        });
        await tx.listingConversation.updateMany({
          where: { listingId },
          data: { lastMessageAt: now, buyerUnread: { increment: 1 } },
        });
      }
      return conversations;
    });
    if (result === null) return { ok: false, error: NOT_FOUND };
    notifiedConversations = result;
  } catch (error) {
    if (errorCode(error) === "P2025") return { ok: false, error: NOT_FOUND };
    console.error("[marketplace] Gagal mengubah ketersediaan:", (error as Error).message);
    return { ok: false, error: "Gagal mengubah ketersediaan, coba lagi" };
  }

  revalidateListing(listing.slug);
  if (notifiedConversations.length > 0) {
    revalidatePath("/marketplace/beli");
    for (const conversation of notifiedConversations) {
      emitChatEvent({ ...conversation, sellerId: listing.sellerId, slug: listing.slug });
    }
  }
  emitListingEvent(listing, "status");
  return { ok: true, availability };
}
