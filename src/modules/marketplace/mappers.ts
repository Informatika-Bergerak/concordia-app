import { AVAILABILITY_LABELS, categoryDisplayLabel, CONDITION_LABELS } from "./constants";
import type { ChatMessage, CommentItem, CommentReply, ConversationSummary } from "./engagement-types";
import type { SellerListing, SellerStats } from "./seller-types";
import { isGifMediaUrl, isVideoMediaUrl } from "../chat/rules";
import type {
  ListingAvailability,
  ListingCategory,
  ListingCondition,
  ListingDetail,
  ListingSummary,
} from "./types";

// Mengubah baris database menjadi bentuk data yang dipakai komponen. Fungsi murni.
// Data pribadi penjual (selain nama dan jurusan) sengaja tidak ikut terbawa ke browser.

/** Baris `Listing` beserta relasi yang dibutuhkan. `price` bertipe bigint dari database. */
export type ListingRow = {
  id: number;
  slug: string;
  title: string;
  description: string;
  price: bigint | number;
  category: ListingCategory;
  categoryOther?: string | null;
  condition: ListingCondition;
  availability: ListingAvailability;
  location: string;
  allowCod: boolean;
  allowShipping: boolean;
  isActive: boolean;
  hiddenByAdminAt?: Date | null;
  createdAt: Date;
  sellerId?: number;
  seller: { name: string; jurusan: string | null; fotoProfil?: string | null };
  photos: { url: string }[];
};

/** bigint -> number. Aman karena batas harga (100 miliar) jauh di bawah 2^53. */
export function priceToNumber(price: bigint | number): number {
  const value = typeof price === "bigint" ? Number(price) : price;
  if (!Number.isSafeInteger(value)) throw new RangeError("Harga di luar rentang yang aman");
  return value;
}

/** `viewerId` (bila ada) dipakai menandai tawaran milik pengguna itu (`isOwn`). */
export function toListingSummary(row: ListingRow, viewerId?: number): ListingSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    price: priceToNumber(row.price),
    location: row.location,
    photoUrl: row.photos[0]?.url ?? null,
    category: row.category,
    condition: row.condition,
    availability: row.availability,
    ...(row.categoryOther ? { categoryOther: row.categoryOther } : {}),
    ...(viewerId !== undefined && row.sellerId === viewerId ? { isOwn: true } : {}),
    ...(row.hiddenByAdminAt ? { hiddenByAdmin: true } : {}),
  };
}

export function toListingDetail(row: ListingRow): ListingDetail {
  return {
    ...toListingSummary(row),
    photos: row.photos.map((photo) => photo.url),
    description: row.description,
    // Spesifikasi rinci belum disimpan di database; rincian dasar diturunkan dari kolom yang ada.
    specs: [],
    details: [
      { label: "Kondisi", value: CONDITION_LABELS[row.condition] },
      { label: "Kategori", value: categoryDisplayLabel(row.category, row.categoryOther) },
      { label: "Ketersediaan", value: AVAILABILITY_LABELS[row.availability] },
    ],
    seller: {
      name: row.seller.name,
      major: row.seller.jurusan ?? "",
      ...(row.seller.fotoProfil ? { photo: row.seller.fotoProfil } : {}),
    },
    allowCod: row.allowCod,
    allowShipping: row.allowShipping,
    postedAt: row.createdAt.toISOString(),
  };
}

/** Untuk Menu Jual. Jumlah dilihat belum dicatat di database, jadi bernilai 0 sampai fitur Insight ada. */
export function toSellerListing(row: ListingRow, views = 0): SellerListing {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    price: priceToNumber(row.price),
    photoUrl: row.photos[0]?.url ?? null,
    availability: row.availability,
    postedAt: row.createdAt.toISOString(),
    views,
    active: row.isActive,
    ...(row.hiddenByAdminAt ? { hiddenByAdmin: true } : {}),
  };
}

/**
 * Ringkasan Dashbor Penjual. Setiap tawaran masuk tepat satu kelompok:
 * terjual (availability SOLD), aktif (dipublikasikan dan belum terjual), atau nonaktif.
 * `pendingChats` = percakapan yang menunggu jawaban penjual (dihitung di query).
 */
export function computeSellerStats(
  rows: { availability: ListingAvailability; isActive: boolean }[],
  pendingChats = 0,
): SellerStats {
  const soldCount = rows.filter((r) => r.availability === "SOLD").length;
  const activeCount = rows.filter((r) => r.availability !== "SOLD" && r.isActive).length;
  const inactiveCount = rows.length - soldCount - activeCount;
  return { pendingChats, totalSales: soldCount, activeCount, soldCount, inactiveCount };
}

// ── Pengguna, komentar, dan percakapan ──────────────────────

/** Nama tampilan: nama panggilan bila ada, selain itu nama resmi (sama dengan getCurrentUser). */
export function displayName(user: { name: string; nickname?: string | null }): string {
  return user.nickname?.trim() || user.name;
}

type NamedUser = { name: string; nickname?: string | null; fotoProfil?: string | null };

export type CommentRow = {
  id: number;
  text: string;
  createdAt: Date;
  authorId: number;
  author: NamedUser;
};

export function toCommentReply(row: CommentRow, viewerId: number, sellerId: number): CommentReply {
  return {
    id: row.id,
    authorName: displayName(row.author),
    ...(row.author.fotoProfil ? { authorPhoto: row.author.fotoProfil } : {}),
    text: row.text,
    createdAt: row.createdAt.toISOString(),
    isOwn: row.authorId === viewerId,
    isSeller: row.authorId === sellerId,
  };
}

export function toCommentItem(
  row: CommentRow & { replies: CommentRow[] },
  viewerId: number,
  sellerId: number,
): CommentItem {
  return {
    ...toCommentReply(row, viewerId, sellerId),
    replies: row.replies.map((reply) => toCommentReply(reply, viewerId, sellerId)),
  };
}

export type MessageRow = {
  id: number;
  senderId: number;
  sender: NamedUser;
  kind: "TEXT" | "OFFER";
  isSystem: boolean;
  text: string | null;
  imageUrl?: string | null;
  offerAmount: bigint | number | null;
  createdAt: Date;
};

export function toChatMessage(row: MessageRow, viewerId: number): ChatMessage {
  return {
    id: row.id,
    isMine: row.senderId === viewerId,
    senderName: displayName(row.sender),
    ...(row.sender.fotoProfil ? { senderPhoto: row.sender.fotoProfil } : {}),
    kind: row.kind,
    isSystem: row.isSystem,
    text: row.text,
    ...(row.imageUrl ? { imageUrl: row.imageUrl } : {}),
    offerAmount: row.offerAmount === null ? null : priceToNumber(row.offerAmount),
    createdAt: row.createdAt.toISOString(),
  };
}

export type ConversationRow = {
  id: number;
  buyerId: number;
  lastMessageAt: Date;
  buyerUnread: number;
  sellerUnread: number;
  sellerArchivedAt: Date | null;
  buyer: NamedUser;
  listing: {
    slug: string;
    title: string;
    price: bigint | number;
    availability: ListingAvailability;
    sellerId: number;
    seller: NamedUser;
    photos: { url: string }[];
  };
  /** Pesan terakhir saja. */
  messages: {
    kind: "TEXT" | "OFFER";
    text: string | null;
    imageUrl?: string | null;
    offerAmount: bigint | number | null;
    isSystem: boolean;
  }[];
};

export function describeLastMessage(message: ConversationRow["messages"][number] | undefined): string {
  if (!message) return "Belum ada pesan";
  if (message.kind === "OFFER" && message.offerAmount !== null) {
    return `Tawaran Rp. ${priceToNumber(message.offerAmount).toLocaleString("id-ID")}`;
  }
  const trimmed = message.text?.trim();
  if (trimmed) return trimmed;
  if (message.imageUrl) {
    if (isVideoMediaUrl(message.imageUrl)) return "🎬 Video";
    if (isGifMediaUrl(message.imageUrl)) return "🎞️ GIF";
    return "📷 Foto";
  }
  return "";
}

export function toConversationSummary(row: ConversationRow, viewerId: number): ConversationSummary {
  const viewerIsSeller = row.listing.sellerId === viewerId;
  const partner = viewerIsSeller ? row.buyer : row.listing.seller;
  return {
    id: row.id,
    partnerName: displayName(partner),
    ...(partner.fotoProfil ? { partnerPhoto: partner.fotoProfil } : {}),
    listing: {
      slug: row.listing.slug,
      title: row.listing.title,
      price: priceToNumber(row.listing.price),
      photoUrl: row.listing.photos[0]?.url ?? null,
      availability: row.listing.availability,
    },
    lastMessage: describeLastMessage(row.messages[0]),
    lastMessageAt: row.lastMessageAt.toISOString(),
    unread: viewerIsSeller ? row.sellerUnread : row.buyerUnread,
    archived: viewerIsSeller && row.sellerArchivedAt !== null,
  };
}
