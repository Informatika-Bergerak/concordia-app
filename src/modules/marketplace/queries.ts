import "server-only";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { ViewerRole } from "../report/rules";
import { MAX_RECENT_VIEWS } from "./constants";
import type {
  CommentItem,
  ConversationDetail,
  ConversationSummary,
  OfferActivity,
  RecentItem,
  SavedItem,
} from "./engagement-types";
import type { ListingFilters } from "./filters";
import {
  computeSellerStats,
  displayName,
  priceToNumber,
  toChatMessage,
  toCommentItem,
  toConversationSummary,
  toListingDetail,
  toListingSummary,
  toSellerListing,
  type ConversationRow,
  type ListingRow,
} from "./mappers";
import { canUseMarketplace, canViewListing, conversationStartBlockReason, isConversationParticipant } from "./rules";
import type { InsightStats, SellerListing, SellerStats } from "./seller-types";
import type { ListingDetail, ListingSummary } from "./types";

type Viewer = { id: number; role: ViewerRole };

// Semua query Marketplace berada di sini. Setiap fungsi menerima pengguna yang sedang login dan
// hanya mengembalikan bentuk data komponen (lihat mappers.ts), bukan baris database mentah.

const userName = { select: { name: true, nickname: true, fotoProfil: true } } as const;
const photoOrder = [{ position: "asc" as const }, { id: "asc" as const }];
const firstPhoto = { select: { url: true }, orderBy: photoOrder, take: 1 };
// Halaman detail dan edit memuat semua foto; kartu dan daftar cukup sampulnya.
const allPhotos = {
  select: { url: true, publicId: true, format: true, bytes: true, width: true, height: true },
  orderBy: photoOrder,
};

const listingSelect = {
  id: true,
  slug: true,
  title: true,
  description: true,
  price: true,
  category: true,
  categoryOther: true,
  condition: true,
  availability: true,
  location: true,
  allowCod: true,
  allowShipping: true,
  isActive: true,
  hiddenByAdminAt: true,
  viewCount: true,
  createdAt: true,
  sellerId: true,
  seller: { select: { name: true, nickname: true, jurusan: true, fotoProfil: true } },
  photos: firstPhoto,
} satisfies Prisma.ListingSelect;

const detailSelect = { ...listingSelect, photos: allPhotos } satisfies Prisma.ListingSelect;

type ListingQueryRow = Prisma.ListingGetPayload<{ select: typeof listingSelect }>;

function toRow(row: ListingQueryRow): ListingRow {
  return { ...row, seller: { name: displayName(row.seller), jurusan: row.seller.jurusan, fotoProfil: row.seller.fotoProfil } };
}

// ── Beranda ──────────────────────────────────────────────────

function listingWhere(filters: ListingFilters, viewerRole?: ViewerRole): Prisma.ListingWhereInput {
  // Tampilan "Disembunyikan" hanya untuk admin: peran lain selalu hanya melihat tawaran aktif.
  const showHidden = filters.hidden && viewerRole === "ADMIN";
  const where: Prisma.ListingWhereInput = showHidden ? { hiddenByAdminAt: { not: null } } : { isActive: true };
  if (filters.category) where.category = filters.category;
  if (filters.condition) where.condition = filters.condition;
  if (filters.min !== null || filters.max !== null) {
    where.price = {
      ...(filters.min !== null && { gte: BigInt(filters.min) }),
      ...(filters.max !== null && { lte: BigInt(filters.max) }),
    };
  }
  if (filters.q) {
    const contains = { contains: filters.q, mode: "insensitive" as const };
    where.OR = [{ title: contains }, { location: contains }, { description: contains }];
  }
  return where;
}

/** `viewerId` menandai tawaran milik pengguna yang sedang melihat (`isOwn`) pada hasilnya. */
export async function getListings(
  filters: ListingFilters,
  viewerId?: number,
  viewerRole?: ViewerRole,
  excludeOwn = false,
): Promise<{ items: ListingSummary[]; hasMore: boolean }> {
  const where = listingWhere(filters, viewerRole);
  if (excludeOwn && viewerId !== undefined) where.sellerId = { not: viewerId };

  const rows = await prisma.listing.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: filters.limit + 1,
    select: listingSelect,
  });
  return {
    items: rows.slice(0, filters.limit).map((row) => toListingSummary(toRow(row), viewerId)),
    hasMore: rows.length > filters.limit,
  };
}

/** Semua tawaran aktif milik pengguna, terpisah dari daftar umum dan mengikuti filter pencarian. */
export async function getOwnListings(filters: ListingFilters, viewerId: number): Promise<ListingSummary[]> {
  const where = listingWhere(filters, "USER");
  where.sellerId = viewerId;
  const rows = await prisma.listing.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: listingSelect,
  });
  return rows.map((row) => toListingSummary(toRow(row), viewerId));
}

// ── Halaman tawaran ──────────────────────────────────────────

export type ListingPageData = {
  listing: ListingDetail;
  isOwner: boolean;
  isActive: boolean;
  saved: boolean;
  comments: CommentItem[];
  /** Percakapan pembeli ini dengan penjual untuk tawaran ini, bila sudah ada. */
  conversationId: number | null;
};

/** null bila tidak ada atau tidak boleh dilihat (tawaran nonaktif milik orang lain tidak dibedakan dari yang tidak ada). */
export async function getListingPage(slug: string, viewer: Viewer): Promise<ListingPageData | null> {
  const row = await prisma.listing.findUnique({ where: { slug }, select: detailSelect });
  if (!row || !canViewListing(viewer, row)) return null;

  const isAdmin = viewer.role === "ADMIN";
  const isOwner = !isAdmin && row.sellerId === viewer.id;
  const [save, conversation, comments] = await Promise.all([
    isAdmin
      ? null
      : prisma.listingSave.findUnique({ where: { listingId_userId: { listingId: row.id, userId: viewer.id } }, select: { userId: true } }),
    isAdmin || isOwner
      ? null
      : prisma.listingConversation.findUnique({
          where: { listingId_buyerId: { listingId: row.id, buyerId: viewer.id } },
          select: { id: true },
        }),
    getComments(row.id, row.sellerId, viewer.id),
  ]);

  return {
    listing: toListingDetail(toRow(row)),
    isOwner,
    isActive: row.isActive,
    saved: save !== null,
    comments,
    conversationId: conversation?.id ?? null,
  };
}

async function getComments(listingId: number, sellerId: number, viewerId: number): Promise<CommentItem[]> {
  const rows = await prisma.listingComment.findMany({
    where: { listingId, parentId: null },
    orderBy: { createdAt: "asc" },
    take: 100,
    select: {
      id: true,
      text: true,
      createdAt: true,
      authorId: true,
      author: userName,
      replies: {
        orderBy: { createdAt: "asc" },
        select: { id: true, text: true, createdAt: true, authorId: true, author: userName },
      },
    },
  });
  return rows.map((row) => toCommentItem(row, viewerId, sellerId));
}

/**
 * Mencatat satu kunjungan: menambah hitungan tawaran dan, bila `viewerId` diberikan, memasukkan tawaran ke
 * riwayat dilihat pengguna itu (melihat ulang hanya memperbarui waktunya; riwayat dibatasi MAX_RECENT_VIEWS,
 * yang terlama dibuang). Dipanggil di luar jalur render (after) dan tidak pernah menggagalkan halaman.
 */
export async function recordListingView(listingId: number, viewerId?: number): Promise<void> {
  try {
    await prisma.listing.update({ where: { id: listingId }, data: { viewCount: { increment: 1 } }, select: { id: true } });
    if (viewerId === undefined) return;

    await prisma.listingRecentView.upsert({
      where: { userId_listingId: { userId: viewerId, listingId } },
      create: { userId: viewerId, listingId },
      update: { viewedAt: new Date() },
      select: { userId: true },
    });
    const overflow = await prisma.listingRecentView.findMany({
      where: { userId: viewerId },
      orderBy: { viewedAt: "desc" },
      skip: MAX_RECENT_VIEWS,
      select: { listingId: true },
    });
    if (overflow.length > 0) {
      await prisma.listingRecentView.deleteMany({
        where: { userId: viewerId, listingId: { in: overflow.map((row) => row.listingId) } },
      });
    }
  } catch (error) {
    console.error("[marketplace] Gagal mencatat kunjungan:", (error as Error).message);
  }
}

// ── Edit tawaran ─────────────────────────────────────────────

export type EditablePhoto = {
  url: string;
  publicId: string;
  format?: "jpg" | "jpeg" | "png" | "webp";
  bytes?: number;
  width?: number;
  height?: number;
};

export async function getListingForEdit(slug: string, userId: number) {
  const row = await prisma.listing.findFirst({ where: { slug, sellerId: userId }, select: detailSelect });
  if (!row) return null;
  // Metadata foto dikirim kembali oleh form saat menyimpan; server tetap memakai data tersimpan untuk foto lama.
  const photos: EditablePhoto[] = row.photos.map((p) => ({
    url: p.url,
    publicId: p.publicId,
    ...(p.format && { format: p.format as EditablePhoto["format"] }),
    ...(p.bytes && { bytes: p.bytes }),
    ...(p.width && { width: p.width }),
    ...(p.height && { height: p.height }),
  }));
  return { listing: toListingDetail(toRow(row as unknown as ListingQueryRow)), photos };
}

// ── Menu Jual ────────────────────────────────────────────────

const conversationSelect = {
  id: true,
  buyerId: true,
  lastMessageAt: true,
  buyerUnread: true,
  sellerUnread: true,
  sellerArchivedAt: true,
  buyer: userName,
  listing: {
    select: {
      slug: true,
      title: true,
      price: true,
      availability: true,
      sellerId: true,
      seller: userName,
      photos: firstPhoto,
    },
  },
  messages: {
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: { kind: true, text: true, imageUrl: true, offerAmount: true, senderId: true, isSystem: true },
  },
} satisfies Prisma.ListingConversationSelect;

export type SellerDashboardData = {
  listings: SellerListing[];
  stats: SellerStats;
  insight: InsightStats;
};

export async function getSellerDashboard(userId: number): Promise<SellerDashboardData> {
  const [rows, conversations, offers, saved] = await Promise.all([
    prisma.listing.findMany({ where: { sellerId: userId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: listingSelect }),
    prisma.listingConversation.findMany({
      where: { listing: { sellerId: userId }, sellerArchivedAt: null },
      select: { messages: { orderBy: { createdAt: "desc" }, take: 1, select: { senderId: true } } },
    }),
    prisma.listingMessage.count({ where: { kind: "OFFER", conversation: { listing: { sellerId: userId } } } }),
    prisma.listingSave.count({ where: { listing: { sellerId: userId } } }),
  ]);

  const pendingChats = conversations.filter((c) => c.messages[0] && c.messages[0].senderId !== userId).length;
  return {
    listings: rows.map((row) => toSellerListing(toRow(row), row.viewCount)),
    stats: computeSellerStats(rows, pendingChats),
    insight: { views: rows.reduce((sum, row) => sum + row.viewCount, 0), directOffers: offers, saved },
  };
}

export type SellerListingData = {
  listing: SellerListing;
  comments: CommentItem[];
  conversations: ConversationSummary[];
  insight: InsightStats;
};

/** null bila tawaran tidak ada atau bukan milik pengguna ini. */
export async function getSellerListing(slug: string, userId: number): Promise<SellerListingData | null> {
  const row = await prisma.listing.findFirst({ where: { slug, sellerId: userId }, select: listingSelect });
  if (!row) return null;

  const [comments, conversations, offers, saved] = await Promise.all([
    getComments(row.id, userId, userId),
    prisma.listingConversation.findMany({
      where: { listingId: row.id },
      orderBy: { lastMessageAt: "desc" },
      take: 100,
      select: conversationSelect,
    }),
    prisma.listingMessage.count({ where: { kind: "OFFER", conversation: { listingId: row.id } } }),
    prisma.listingSave.count({ where: { listingId: row.id } }),
  ]);

  return {
    listing: toSellerListing(toRow(row), row.viewCount),
    comments,
    conversations: conversations.map((c) => toConversationSummary(c as ConversationRow, userId)),
    insight: { views: row.viewCount, directOffers: offers, saved },
  };
}

// ── Menu Beli ────────────────────────────────────────────────

export type BuyerDashboardData = {
  offers: OfferActivity[];
  saved: SavedItem[];
  recent: RecentItem[];
  conversations: ConversationSummary[];
};

export async function getBuyerDashboard(userId: number): Promise<BuyerDashboardData> {
  const [offerRows, savedRows, recentRows, conversationRows] = await Promise.all([
    prisma.listingMessage.findMany({
      where: { senderId: userId, kind: "OFFER" },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        offerAmount: true,
        createdAt: true,
        conversationId: true,
        conversation: { select: { listing: { select: { slug: true, title: true, price: true, availability: true, photos: firstPhoto } } } },
      },
    }),
    prisma.listingSave.findMany({
      where: { userId, listing: { isActive: true } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        createdAt: true,
        listing: { select: { id: true, slug: true, title: true, price: true, availability: true, photos: firstPhoto } },
      },
    }),
    prisma.listingRecentView.findMany({
      where: { userId, listing: { isActive: true } },
      orderBy: { viewedAt: "desc" },
      take: 50,
      select: {
        viewedAt: true,
        listing: { select: { id: true, slug: true, title: true, price: true, availability: true, photos: firstPhoto } },
      },
    }),
    prisma.listingConversation.findMany({
      where: { buyerId: userId },
      orderBy: { lastMessageAt: "desc" },
      take: 100,
      select: conversationSelect,
    }),
  ]);

  return {
    offers: offerRows.map((row) => ({
      id: row.id,
      conversationId: row.conversationId,
      slug: row.conversation.listing.slug,
      title: row.conversation.listing.title,
      photoUrl: row.conversation.listing.photos[0]?.url ?? null,
      availability: row.conversation.listing.availability,
      amount: priceToNumber(row.offerAmount ?? 0),
      askingPrice: priceToNumber(row.conversation.listing.price),
      createdAt: row.createdAt.toISOString(),
    })),
    saved: savedRows.map((row) => ({
      id: row.listing.id,
      slug: row.listing.slug,
      title: row.listing.title,
      price: priceToNumber(row.listing.price),
      photoUrl: row.listing.photos[0]?.url ?? null,
      availability: row.listing.availability,
      savedAt: row.createdAt.toISOString(),
    })),
    recent: recentRows.map((row) => ({
      id: row.listing.id,
      slug: row.listing.slug,
      title: row.listing.title,
      price: priceToNumber(row.listing.price),
      photoUrl: row.listing.photos[0]?.url ?? null,
      availability: row.listing.availability,
      viewedAt: row.viewedAt.toISOString(),
    })),
    conversations: conversationRows.map((c) => toConversationSummary(c as ConversationRow, userId)),
  };
}

export async function getAllMarketplaceConversations(userId: number): Promise<ConversationSummary[]> {
  const rows = await prisma.listingConversation.findMany({
    where: { OR: [{ buyerId: userId }, { listing: { sellerId: userId } }] },
    orderBy: [{ lastMessageAt: "desc" }, { id: "desc" }],
    take: 100,
    select: conversationSelect,
  });
  return rows.map((c) => toConversationSummary(c as ConversationRow, userId));
}

// ── Percakapan ───────────────────────────────────────────────

/** Percakapan yang sudah ada; membuka percakapan menandainya sudah dibaca oleh pengguna ini. null bila bukan peserta. */
export async function getConversation(id: number, viewer: Viewer): Promise<ConversationDetail | null> {
  if (!canUseMarketplace(viewer.role)) return null;

  const row = await prisma.listingConversation.findUnique({
    where: { id },
    select: {
      id: true,
      buyerId: true,
      buyerUnread: true,
      sellerUnread: true,
      buyer: userName,
      listing: { select: { ...listingSelect } },
      messages: {
        orderBy: { createdAt: "asc" },
        take: 500,
        select: {
          id: true,
          senderId: true,
          sender: userName,
          kind: true,
          text: true,
          imageUrl: true,
          offerAmount: true,
          isSystem: true,
          createdAt: true,
        },
      },
    },
  });
  if (!row || !isConversationParticipant(viewer.id, row)) return null;

  const viewerIsSeller = row.listing.sellerId === viewer.id;
  const unread = viewerIsSeller ? row.sellerUnread : row.buyerUnread;
  if (unread > 0) {
    await prisma.listingConversation.update({
      where: { id },
      data: viewerIsSeller ? { sellerUnread: 0 } : { buyerUnread: 0 },
      select: { id: true },
    });
  }

  const partner = viewerIsSeller ? row.buyer : row.listing.seller;

  return {
    id: row.id,
    partnerName: displayName(partner),
    ...(partner.fotoProfil ? { partnerPhoto: partner.fotoProfil } : {}),
    listing: toListingSummary(toRow(row.listing)),
    messages: row.messages.map((message) => toChatMessage(message, viewer.id)),
    viewerIsSeller,
  };
}

export type NewConversationData =
  | { kind: "existing"; conversationId: number }
  | { kind: "draft"; conversation: ConversationDetail };

/** Untuk /marketplace/pesan/baru?listing=<slug>: arahkan ke percakapan yang ada atau tampilkan percakapan kosong. */
export async function getNewConversation(slug: string, viewer: Viewer): Promise<NewConversationData | null> {
  const row = await prisma.listing.findUnique({ where: { slug }, select: listingSelect });
  if (!row || conversationStartBlockReason(viewer, row) !== null) return null;

  const existing = await prisma.listingConversation.findUnique({
    where: { listingId_buyerId: { listingId: row.id, buyerId: viewer.id } },
    select: { id: true },
  });
  if (existing) return { kind: "existing", conversationId: existing.id };

  return {
    kind: "draft",
    conversation: {
      id: null,
      partnerName: displayName(row.seller),
      ...(row.seller.fotoProfil ? { partnerPhoto: row.seller.fotoProfil } : {}),
      listing: toListingSummary(toRow(row)),
      messages: [],
      viewerIsSeller: false,
    },
  };
}
