"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight, MessageCircle, Send } from "lucide-react";
import { ListingPhoto } from "@/components/marketplace/listing-photo";
import { Avatar } from "@/components/ui/avatar";
import { useRealtimeRefresh } from "@/lib/realtime/use-realtime";
import { sendMessageAction } from "@/modules/marketplace/chat-actions";
import { AVAILABILITY_LABELS, MAX_MESSAGE_LENGTH } from "@/modules/marketplace/constants";
import type { ConversationDetail } from "@/modules/marketplace/engagement-types";
import { dayKey, formatLongDate, formatRupiah, formatTime } from "@/modules/marketplace/format";
import styles from "./chat.module.css";

type Props = {
  conversation: ConversationDetail;
};

const REFRESH_INTERVAL = 6000;

export function MarketplaceChatRoom({ conversation }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { listing, messages, viewerIsSeller } = conversation;

  const { connected } = useRealtimeRefresh([], {
    includeUser: true,
    enabled: conversation.id !== null,
    types: ["chat."],
    filter: (event) => Number(event.data?.conversationId) === conversation.id,
    delay: 80,
  });

  useEffect(() => {
    if (conversation.id === null || connected) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, REFRESH_INTERVAL);
    return () => window.clearInterval(timer);
  }, [conversation.id, connected, router]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (text === "" || pending || conversation.id === null) return;
    const conversationId = conversation.id;
    setError(null);
    startTransition(async () => {
      const result = await sendMessageAction({ conversationId, text });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDraft("");
      inputRef.current?.focus();
      router.refresh();
    });
  }

  const listingHref = viewerIsSeller ? `/marketplace/jual/${listing.slug}` : `/marketplace/${listing.slug}`;

  return (
    <section className={styles.roomPage} aria-label={`Chat Marketplace dengan ${conversation.partnerName}`}>
      <header className={styles.roomHeader}>
        <Link href="/chat" className={styles.backBtn} aria-label="Kembali ke daftar chat">
          <ArrowLeft size={20} />
        </Link>
        <div className={styles.partnerLink}>
          <Avatar name={conversation.partnerName} src={conversation.partnerPhoto} size={38} />
          <span className={styles.partnerInfo}>
            <span className={styles.partnerName}>{conversation.partnerName}</span>
            <span className={styles.partnerSub}>
              {viewerIsSeller ? "Pembeli" : "Penjual"} · {listing.title}
            </span>
          </span>
        </div>
      </header>

      <Link href={listingHref} className={styles.mpRoomCard}>
        <ListingPhoto src={listing.photoUrl} alt={`Foto ${listing.title}`} className={styles.mpRoomThumb} />
        <span className={styles.mpRoomCopy}>
          <strong>{listing.title}</strong>
          <span className={styles.mpRoomMeta}>
            <span className={styles.mpRoomPrice}>{formatRupiah(listing.price)}</span>
            <span>·</span>
            <span>{AVAILABILITY_LABELS[listing.availability]}</span>
            {listing.location ? (
              <>
                <span>·</span>
                <span>{listing.location}</span>
              </>
            ) : null}
          </span>
        </span>
        <ChevronRight size={16} color="var(--ink-muted)" aria-hidden="true" />
      </Link>

      <div className={styles.messages} role="log" aria-live="polite" aria-label="Percakapan Marketplace">
        {messages.length === 0 ? (
          <div className={styles.messagesEmpty}>
            <MessageCircle size={32} />
            <strong>Mulai percakapan dengan {conversation.partnerName}</strong>
            <span>Tanyakan kondisi barang atau atur pertemuan.</span>
          </div>
        ) : (
          messages.map((message, index) => {
            const showDate = index === 0 || dayKey(messages[index - 1].createdAt) !== dayKey(message.createdAt);
            return (
              <div key={message.id}>
                {showDate && <div className={styles.dateDivider}>{formatLongDate(message.createdAt)}</div>}
                <div className={`${styles.msgRow} ${message.isMine ? styles.msgRowOwn : styles.msgRowOther}`}>
                  <div
                    className={`${styles.msgBubble} ${message.isMine ? styles.msgBubbleOwn : styles.msgBubbleOther}`}
                  >
                    {message.kind === "OFFER" && message.offerAmount !== null ? (
                      <>
                        <span className={styles.mpOfferLabel}>Tawaran harga</span>
                        <span className={styles.mpOfferValue}>{formatRupiah(message.offerAmount)}</span>
                      </>
                    ) : (
                      <span>{message.text}</span>
                    )}
                    <div className={styles.msgFooter}>
                      <time>{formatTime(message.createdAt)}</time>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <div className={styles.composerWrap}>
        {error && (
          <p className={styles.errorBar} role="alert">
            {error}
          </p>
        )}
        <form className={styles.composer} onSubmit={handleSubmit}>
          <input
            ref={inputRef}
            className={styles.composerInput}
            value={draft}
            maxLength={MAX_MESSAGE_LENGTH}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Ketik pesan..."
            aria-label="Ketik pesan"
          />
          <button
            type="submit"
            className={styles.sendBtn}
            aria-label="Kirim pesan"
            disabled={pending || draft.trim() === ""}
          >
            <Send size={17} aria-hidden="true" />
          </button>
        </form>
      </div>
    </section>
  );
}
