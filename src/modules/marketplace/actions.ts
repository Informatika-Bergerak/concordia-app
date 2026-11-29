"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/guards";
import { deleteAsset } from "@/lib/cloudinary/upload";
import { prisma } from "@/lib/db";
import { listingManageBlockReason } from "./rules";
import {
  createListingInputSchema,
  deleteListingSchema,
  setListingActiveSchema,
  updateListingInputSchema,
} from "./schemas";
import { generateListingSlug } from "./slug";

export type ActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

const NOT_FOUND = "Tawaran tidak ditemukan";
const INVALID_PHOTO = "Foto tidak valid";

function collectFieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    fieldErrors[key] ??= issue.message;
  }
  return fieldErrors;
}

const errorCode = (error: unknown) => (error as { code?: string }).code;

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

  const parsed = createListingInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0].message,
      fieldErrors: collectFieldErrors(parsed.error.issues),
    };
  }
  const { photo, price, ...data } = parsed.data;
  if (!isTrustedPhoto(photo)) {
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
            price: BigInt(price),
            slug: generateListingSlug(data.title),
            sellerId: user.id,
            photos: {
              create: {
                url: photo.url,
                publicId: photo.publicId,
                format: photo.format,
                bytes: photo.bytes,
                width: photo.width,
                height: photo.height,
              },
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
    return { ok: true, id: listing.id, slug: listing.slug };
  } catch (error) {
    console.error("[marketplace] Gagal membuat tawaran:", (error as Error).message);
    return { ok: false, error: "Gagal menyimpan tawaran, coba lagi" };
  }
}

// Mengubah tawaran milik sendiri. `photo` tidak dikirim berarti foto tetap; objek berarti diganti
// (berkas lama dihapus dari Cloudinary setelah database berhasil diubah). Slug tidak pernah berubah.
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
  const { listingId, photo, price, ...data } = parsed.data;

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, slug: true, sellerId: true, isActive: true, photos: { select: { publicId: true } } },
  });
  // Tawaran nonaktif milik orang lain disembunyikan (tidak dibedakan dari yang tidak ada).
  if (!listing || (listing.sellerId !== user.id && !listing.isActive)) {
    return { ok: false, error: NOT_FOUND };
  }
  const blocked = listingManageBlockReason(user, listing);
  if (blocked) return { ok: false, error: blocked };

  if (photo && !isTrustedPhoto(photo)) {
    return { ok: false, error: INVALID_PHOTO, fieldErrors: { photo: INVALID_PHOTO } };
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.listing.update({
        where: { id: listingId },
        data: { ...data, price: BigInt(price) },
      });
      if (photo) {
        await tx.listingPhoto.deleteMany({ where: { listingId } });
        await tx.listingPhoto.create({
          data: {
            listingId,
            url: photo.url,
            publicId: photo.publicId,
            format: photo.format,
            bytes: photo.bytes,
            width: photo.width,
            height: photo.height,
          },
        });
      }
    });
  } catch (error) {
    if (errorCode(error) === "P2025") return { ok: false, error: NOT_FOUND };
    console.error("[marketplace] Gagal memperbarui tawaran:", (error as Error).message);
    return { ok: false, error: "Gagal menyimpan perubahan, coba lagi" };
  }

  if (photo) {
    await removeAssets(listing.photos.map((p) => p.publicId).filter((id) => id !== photo.publicId));
  }

  revalidateListing(listing.slug);
  return { ok: true, id: listing.id, slug: listing.slug };
}

// Mengaktifkan atau menonaktifkan tawaran ("Non-Aktifkan Produk"). Yang nonaktif tidak tampil
// di daftar umum, tetapi tetap ada di Menu Jual.
export async function setListingActiveAction(
  input: unknown,
): Promise<ActionResult<{ isActive: boolean }>> {
  const { user } = await requireRole(["USER", "MODERATOR"]);

  const parsed = setListingActiveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Permintaan tidak valid" };
  const { listingId, isActive } = parsed.data;

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, slug: true, sellerId: true, isActive: true },
  });
  if (!listing || (listing.sellerId !== user.id && !listing.isActive)) {
    return { ok: false, error: NOT_FOUND };
  }
  const blocked = listingManageBlockReason(user, listing);
  if (blocked) return { ok: false, error: blocked };

  try {
    await prisma.listing.update({ where: { id: listingId }, data: { isActive } });
  } catch (error) {
    if (errorCode(error) === "P2025") return { ok: false, error: NOT_FOUND };
    console.error("[marketplace] Gagal mengubah status tawaran:", (error as Error).message);
    return { ok: false, error: "Gagal mengubah status tawaran, coba lagi" };
  }

  revalidateListing(listing.slug);
  return { ok: true, isActive };
}

// Menghapus tawaran milik sendiri beserta fotonya (database dihapus lebih dulu, lalu Cloudinary).
export async function deleteListingAction(input: unknown): Promise<ActionResult> {
  const { user } = await requireRole(["USER", "MODERATOR"]);

  const parsed = deleteListingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Permintaan tidak valid" };
  const { listingId } = parsed.data;

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, slug: true, sellerId: true, isActive: true, photos: { select: { publicId: true } } },
  });
  if (!listing || (listing.sellerId !== user.id && !listing.isActive)) {
    return { ok: false, error: NOT_FOUND };
  }
  const blocked = listingManageBlockReason(user, listing);
  if (blocked) return { ok: false, error: blocked };

  try {
    await prisma.listing.delete({ where: { id: listingId } });
  } catch (error) {
    if (errorCode(error) === "P2025") return { ok: false, error: NOT_FOUND };
    console.error("[marketplace] Gagal menghapus tawaran:", (error as Error).message);
    return { ok: false, error: "Gagal menghapus tawaran, coba lagi" };
  }

  await removeAssets(listing.photos.map((p) => p.publicId));

  revalidateListing(listing.slug);
  return { ok: true };
}
