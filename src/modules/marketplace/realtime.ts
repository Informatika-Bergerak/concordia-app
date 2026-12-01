import { publish } from "@/lib/realtime/hub";
import { topics } from "@/lib/realtime/topics";

// Penerbit kejadian realtime Marketplace. Dipanggil server action SETELAH data tersimpan. Muatan hanya
// berisi slug dan id (tidak pernah judul, harga, atau isi pesan); browser mengambil data terbaru lewat
// halaman yang sudah punya pemeriksaan hak akses. Tidak pernah melempar galat ke pemanggil.

type ListingRef = { slug: string; sellerId: number };

/** Tawaran dibuat, diubah, dihapus, atau berubah status (aktif/nonaktif, ketersediaan). */
export function emitListingEvent(listing: ListingRef, kind: "created" | "updated" | "deleted" | "status"): void {
  publish(
    [topics.marketplace, topics.listing(listing.slug), topics.user(listing.sellerId)],
    `listing.${kind}`,
    { slug: listing.slug },
  );
}

/** Ada yang menyimpan atau membatalkan simpan: hanya Dashbor Penjual yang perlu tahu. */
export function emitListingSaved(listing: ListingRef): void {
  publish([topics.user(listing.sellerId)], "listing.saved", { slug: listing.slug });
}

/** Komentar atau balasan ditambah/dihapus: semua yang membuka tawaran, plus penjual di halaman kelola. */
export function emitCommentEvent(listing: ListingRef): void {
  publish([topics.listing(listing.slug), topics.user(listing.sellerId)], "comment.changed", { slug: listing.slug });
}

/** Pesan atau tawaran baru di percakapan: kedua pihak (termasuk tab lain milik pengirim). */
export function emitChatEvent(conversation: { id: number; buyerId: number; sellerId: number; slug: string }): void {
  publish([topics.user(conversation.buyerId), topics.user(conversation.sellerId)], "chat.message", {
    conversationId: conversation.id,
    slug: conversation.slug,
  });
}
