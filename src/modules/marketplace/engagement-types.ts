import type { ListingSummary } from "./types";

// Bentuk data komentar dan percakapan untuk komponen. Identitas pengguna (id, username, email)
// sengaja tidak ikut: komponen hanya butuh nama dan penanda `isOwn` / `isSeller`.

export type CommentReply = {
  id: number;
  authorName: string;
  authorPhoto?: string | null;
  text: string;
  createdAt: string;
  isOwn: boolean;
  isSeller: boolean;
};

export type CommentItem = CommentReply & {
  replies: CommentReply[];
};

export type ConversationSummary = {
  id: number;
  partnerName: string;
  partnerPhoto?: string | null;
  listing: Pick<ListingSummary, "slug" | "title" | "price" | "photoUrl" | "availability">;
  lastMessage: string;
  lastMessageAt: string;
  unread: number;
  archived: boolean;
};

export type ChatMessage = {
  id: number;
  isMine: boolean;
  senderName: string;
  senderPhoto?: string | null;
  kind: "TEXT" | "OFFER";
  isSystem: boolean;
  text: string | null;
  imageUrl?: string | null;
  offerAmount: number | null;
  createdAt: string;
};

export type ConversationDetail = {
  /** null = percakapan belum dibuat (dibuat saat pesan pertama dikirim). */
  id: number | null;
  partnerName: string;
  partnerPhoto?: string | null;
  listing: ListingSummary;
  messages: ChatMessage[];
  viewerIsSeller: boolean;
};

/** Riwayat tawaran langsung milik pembeli (Menu Beli > Aktivitas Terbaru). */
export type OfferActivity = {
  id: number;
  conversationId: number;
  slug: string;
  title: string;
  photoUrl: string | null;
  availability: ListingSummary["availability"];
  amount: number;
  askingPrice: number;
  createdAt: string;
};

export type SavedItem = {
  id: number;
  slug: string;
  title: string;
  price: number;
  photoUrl: string | null;
  availability: ListingSummary["availability"];
  savedAt: string;
};

/** Tawaran yang terakhir dilihat pengguna (Menu Beli > Dilihat). */
export type RecentItem = {
  id: number;
  slug: string;
  title: string;
  price: number;
  photoUrl: string | null;
  availability: ListingSummary["availability"];
  viewedAt: string;
};
