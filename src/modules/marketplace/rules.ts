import type { ViewerRole } from "../report/rules";
import type { ListingCategory } from "./types";

// Aturan murni (tanpa akses database) untuk Marketplace, supaya mudah diuji.

/** Marketplace dipakai mahasiswa, dosen, dan moderator untuk berjual beli; admin hanya mengelola. */
export function canUseMarketplace(role: ViewerRole): boolean {
  return role !== "ADMIN";
}

/** Teks kategori hanya disimpan untuk kategori "Lainnya"; kategori lain selalu null. */
export function normalizeCategoryOther(category: ListingCategory, other?: string | null): string | null {
  if (category !== "OTHER") return null;
  return other?.trim() || null;
}

/** Semua peran (termasuk admin) dapat membuka halaman Marketplace. */
export function canViewMarketplace(role: ViewerRole): boolean {
  return role === "USER" || role === "MODERATOR" || role === "ADMIN";
}

export function listingCreateBlockReason(role: ViewerRole): string | null {
  return canUseMarketplace(role) ? null : "Admin tidak membuat tawaran";
}

/** Alasan pengguna tidak boleh mengubah atau menandai ketersediaan tawaran ini; null bila boleh. */
export function listingManageBlockReason(
  viewer: { id: number; role: ViewerRole },
  listing: { sellerId: number },
): string | null {
  if (!canUseMarketplace(viewer.role)) return "Admin tidak mengelola tawaran";
  if (listing.sellerId !== viewer.id) return "Hanya penjual yang dapat mengelola tawaran ini";
  return null;
}

/** Alasan pengguna tidak boleh menyembunyikan atau menghapus tawaran ini; null bila boleh. */
export function listingModerateBlockReason(
  viewer: { id: number; role: ViewerRole },
  listing: { sellerId: number },
): string | null {
  if (viewer.role === "ADMIN") return null;
  if (listing.sellerId !== viewer.id) return "Hanya penjual yang dapat mengelola tawaran ini";
  return null;
}

/** Penjual tidak boleh mengaktifkan kembali tawaran yang disembunyikan admin; admin selalu boleh. */
export function listingActivateBlockReason(
  viewer: { role: ViewerRole },
  listing: { hiddenByAdminAt?: Date | null },
  nextIsActive: boolean,
): string | null {
  if (viewer.role === "ADMIN" || !nextIsActive) return null;
  return listing.hiddenByAdminAt ? "Tawaran ini disembunyikan admin dan hanya admin yang dapat menampilkannya" : null;
}

/** Tawaran yang dinonaktifkan hanya dapat dibuka penjualnya atau admin; yang aktif dapat dibuka semua peran. */
export function canViewListing(
  viewer: { id: number; role: ViewerRole },
  listing: { sellerId: number; isActive: boolean },
): boolean {
  if (viewer.role === "ADMIN") return true;
  return listing.isActive || listing.sellerId === viewer.id;
}

/** Tampil di daftar umum (grid beranda Marketplace). */
export function isPubliclyListed(listing: { isActive: boolean }): boolean {
  return listing.isActive;
}

// ── Percakapan, tawaran langsung, dan komentar ───────────────

/** Alasan pengguna tidak boleh memulai percakapan atau menawar tawaran ini; null bila boleh. */
export function conversationStartBlockReason(
  viewer: { id: number; role: ViewerRole },
  listing: { sellerId: number; isActive: boolean; availability?: "AVAILABLE" | "LIMITED" | "SOLD" },
): string | null {
  if (!canUseMarketplace(viewer.role)) return "Admin tidak memakai Marketplace";
  if (listing.sellerId === viewer.id) return "Anda tidak dapat mengirim pesan ke tawaran sendiri";
  if (!listing.isActive) return "Tawaran ini tidak aktif";
  if (listing.availability === "SOLD") return "Barang ini sudah terjual";
  return null;
}

/** Tawaran harga tidak dapat diajukan untuk barang yang sudah terjual. */
export function offerBlockReason(listing: { availability: "AVAILABLE" | "LIMITED" | "SOLD" }): string | null {
  return listing.availability === "SOLD" ? "Barang ini sudah terjual" : null;
}

/** Hanya pembeli dan penjual tawaran tersebut yang boleh membuka dan membalas percakapan. */
export function isConversationParticipant(
  viewerId: number,
  conversation: { buyerId: number; listing: { sellerId: number } },
): boolean {
  return conversation.buyerId === viewerId || conversation.listing.sellerId === viewerId;
}

/** Komentar boleh dihapus penulisnya atau penjual tawaran tersebut (moderasi halaman sendiri). */
export function canDeleteComment(viewerId: number, comment: { authorId: number }, listing: { sellerId: number }): boolean {
  return comment.authorId === viewerId || listing.sellerId === viewerId;
}

/** Balasan komentar hanya dari penjual, dan hanya untuk komentar tingkat atas. */
export function commentReplyBlockReason(
  viewerId: number,
  listing: { sellerId: number },
  parent: { parentId: number | null; listingId: number },
  listingId: number,
): string | null {
  if (parent.listingId !== listingId) return "Komentar tidak ditemukan";
  if (parent.parentId !== null) return "Balasan tidak dapat dibalas lagi";
  if (listing.sellerId !== viewerId) return "Hanya penjual yang dapat membalas komentar";
  return null;
}
