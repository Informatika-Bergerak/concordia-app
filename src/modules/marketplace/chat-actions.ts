"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { type ActionResult, collectFieldErrors, INVALID_REQUEST, NOT_FOUND } from "./action-result";
import { emitChatEvent } from "./realtime";
import { canUseMarketplace, conversationStartBlockReason, isConversationParticipant, offerBlockReason } from "./rules";
import { makeOfferSchema, sendMessageSchema, setConversationArchivedSchema, startConversationSchema } from "./schemas";

const listingGate = { id: true, slug: true, sellerId: true, isActive: true, availability: true } as const;

function revalidateChat(slug: string) {
  revalidatePath("/marketplace/beli");
  revalidatePath(`/marketplace/jual/${slug}`);
  revalidatePath("/marketplace/jual");
  revalidatePath("/chat");
}

/**
 * Pesan pertama atau tawaran dari pembeli. Percakapan (satu per pasangan tawaran dan pembeli) dibuat
 * bila belum ada; pesan dan penghitung belum-dibaca penjual diperbarui dalam satu transaksi.
 */
async function appendBuyerMessage(
  listing: { id: number; slug: string; sellerId: number },
  buyerId: number,
  message: { kind: "TEXT"; text: string } | { kind: "OFFER"; amount: number },
): Promise<number> {
  const conversationId = await prisma.$transaction(async (tx) => {
    const conversation = await tx.listingConversation.upsert({
      where: { listingId_buyerId: { listingId: listing.id, buyerId } },
      create: { listingId: listing.id, buyerId },
      update: {},
      select: { id: true },
    });
    await tx.listingMessage.create({
      data:
        message.kind === "TEXT"
          ? { conversationId: conversation.id, senderId: buyerId, kind: "TEXT", text: message.text }
          : { conversationId: conversation.id, senderId: buyerId, kind: "OFFER", offerAmount: BigInt(message.amount) },
    });
    await tx.listingConversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: new Date(), sellerUnread: { increment: 1 }, sellerArchivedAt: null },
      select: { id: true },
    });
    return conversation.id;
  });
  revalidateChat(listing.slug);
  emitChatEvent({ id: conversationId, buyerId, sellerId: listing.sellerId, slug: listing.slug });
  return conversationId;
}

// Pesan pertama ke penjual dari halaman tawaran. Admin dan penjual sendiri ditolak; tawaran nonaktif tidak dapat dihubungi.
export async function startConversationAction(input: unknown): Promise<ActionResult<{ conversationId: number }>> {
  const { user } = await requireRole(["USER", "MODERATOR"]);

  const parsed = startConversationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message, fieldErrors: collectFieldErrors(parsed.error.issues) };
  }

  const listing = await prisma.listing.findUnique({ where: { id: parsed.data.listingId }, select: listingGate });
  if (!listing || (!listing.isActive && listing.sellerId !== user.id)) return { ok: false, error: NOT_FOUND };
  const blocked = conversationStartBlockReason(user, listing);
  if (blocked) return { ok: false, error: blocked };

  try {
    const conversationId = await appendBuyerMessage(listing, user.id, { kind: "TEXT", text: parsed.data.text });
    return { ok: true, conversationId };
  } catch (error) {
    console.error("[marketplace] Gagal memulai percakapan:", (error as Error).message);
    return { ok: false, error: "Gagal mengirim pesan, coba lagi" };
  }
}

// Tawaran harga langsung. Tersimpan sebagai pesan jenis OFFER di percakapan pembeli dengan penjual.
export async function makeOfferAction(input: unknown): Promise<ActionResult<{ conversationId: number }>> {
  const { user } = await requireRole(["USER", "MODERATOR"]);

  const parsed = makeOfferSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message, fieldErrors: collectFieldErrors(parsed.error.issues) };
  }

  const listing = await prisma.listing.findUnique({ where: { id: parsed.data.listingId }, select: listingGate });
  if (!listing || (!listing.isActive && listing.sellerId !== user.id)) return { ok: false, error: NOT_FOUND };
  const blocked = conversationStartBlockReason(user, listing) ?? offerBlockReason(listing);
  if (blocked) return { ok: false, error: blocked };

  try {
    const conversationId = await appendBuyerMessage(listing, user.id, { kind: "OFFER", amount: parsed.data.amount });
    return { ok: true, conversationId };
  } catch (error) {
    console.error("[marketplace] Gagal mengirim tawaran:", (error as Error).message);
    return { ok: false, error: "Gagal mengirim tawaran, coba lagi" };
  }
}

// Balasan di percakapan yang sudah ada, oleh pembeli maupun penjual. Penghitung belum-dibaca bertambah untuk lawan bicara.
export async function sendMessageAction(input: unknown): Promise<ActionResult<{ messageId: number }>> {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  if (!canUseMarketplace(user.role)) return { ok: false, error: "Admin tidak memakai Marketplace" };

  const parsed = sendMessageSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message, fieldErrors: collectFieldErrors(parsed.error.issues) };
  }
  const { conversationId, text, imageUrl } = parsed.data;

  const conversation = await prisma.listingConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, buyerId: true, listing: { select: { slug: true, sellerId: true } } },
  });
  // Bukan peserta tidak dibedakan dari percakapan yang tidak ada.
  if (!conversation || !isConversationParticipant(user.id, conversation)) {
    return { ok: false, error: "Percakapan tidak ditemukan" };
  }

  const viewerIsSeller = conversation.listing.sellerId === user.id;
  try {
    const messageId = await prisma.$transaction(async (tx) => {
      const message = await tx.listingMessage.create({
        data: {
          conversationId,
          senderId: user.id,
          kind: "TEXT",
          text: text || null,
          imageUrl: imageUrl ?? null,
        },
        select: { id: true },
      });
      await tx.listingConversation.update({
        where: { id: conversationId },
        data: {
          lastMessageAt: new Date(),
          ...(viewerIsSeller
            ? { buyerUnread: { increment: 1 } }
            : { sellerUnread: { increment: 1 }, sellerArchivedAt: null }),
        },
        select: { id: true },
      });
      return message.id;
    });
    revalidateChat(conversation.listing.slug);
    emitChatEvent({ id: conversationId, buyerId: conversation.buyerId, sellerId: conversation.listing.sellerId, slug: conversation.listing.slug });
    return { ok: true, messageId };
  } catch (error) {
    console.error("[marketplace] Gagal mengirim pesan:", (error as Error).message);
    return { ok: false, error: "Gagal mengirim pesan, coba lagi" };
  }
}

export async function setConversationArchivedAction(
  input: unknown,
): Promise<ActionResult<{ archived: boolean }>> {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  const parsed = setConversationArchivedSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: INVALID_REQUEST };

  const { conversationId, archived } = parsed.data;
  const conversation = await prisma.listingConversation.findUnique({
    where: { id: conversationId },
    select: { listing: { select: { slug: true, sellerId: true } } },
  });
  if (!conversation || conversation.listing.sellerId !== user.id) {
    return { ok: false, error: "Percakapan tidak ditemukan" };
  }

  try {
    await prisma.listingConversation.update({
      where: { id: conversationId },
      data: {
        sellerArchivedAt: archived ? new Date() : null,
        ...(archived ? { sellerUnread: 0 } : {}),
      },
      select: { id: true },
    });
  } catch (error) {
    console.error("[marketplace] Gagal mengubah arsip percakapan:", (error as Error).message);
    return { ok: false, error: "Gagal mengubah arsip percakapan, coba lagi" };
  }

  revalidateChat(conversation.listing.slug);
  return { ok: true, archived };
}
