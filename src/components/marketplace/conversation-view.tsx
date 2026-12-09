"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Send } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { isGifMediaUrl, isVideoMediaUrl } from "@/modules/chat/rules";
import { AVAILABILITY_LABELS, MAX_MESSAGE_LENGTH } from "@/modules/marketplace/constants";
import { useRealtimeRefresh } from "@/lib/realtime/use-realtime";
import { sendMessageAction, startConversationAction } from "@/modules/marketplace/chat-actions";
import type { ConversationDetail } from "@/modules/marketplace/engagement-types";
import { dayKey, formatLongDate, formatRupiah, formatTime } from "@/modules/marketplace/format";
import { ListingPhoto } from "./listing-photo";
import base from "./marketplace.module.css";
import styles from "./seller.module.css";

type Props = {
  conversation: ConversationDetail;
  backHref: string;
};

/** Selang pembaruan cadangan (milidetik) yang hanya berjalan saat WebSocket terputus; berhenti saat tab tidak terlihat. */
const REFRESH_INTERVAL = 6000;

export function ConversationView({ conversation, backHref }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { listing, messages } = conversation;

  // Pesan baru dari lawan bicara tiba lewat WebSocket; membuka ulang halaman juga menandainya terbaca.
  const { connected } = useRealtimeRefresh([], {
    includeUser: true,
    enabled: conversation.id !== null,
    types: ["chat."],
    filter: (event) => Number(event.data?.conversationId) === conversation.id,
    delay: 80,
  });

  // Cadangan: bila WebSocket terputus, muat ulang berkala selama tab terlihat.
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

  function send() {
    const text = draft.trim();
    if (text === "" || pending) return;
    setError(null);
    startTransition(async () => {
      if (conversation.id === null) {
        // Percakapan dibuat bersamaan dengan pesan pertama, lalu halaman berpindah ke alamat percakapan.
        const result = await startConversationAction({ listingId: listing.id, text });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setDraft("");
        router.replace(`/marketplace/pesan/${result.conversationId}`);
        return;
      }
      const result = await sendMessageAction({ conversationId: conversation.id, text });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDraft("");
      router.refresh();
    });
  }

  return (
    <div className={base.page}>
      <div className={styles.chatShell}>
        <header className={styles.chatTop}>
          <Link href={backHref} className={base.backBtn} aria-label="Kembali">
            <ArrowLeft size={22} aria-hidden="true" />
          </Link>
          <Avatar name={conversation.partnerName} src={conversation.partnerPhoto} size={40} />
          <h1 className={styles.chatTitle}>{conversation.partnerName}</h1>
        </header>

        <div className={styles.chatBody} role="log" aria-live="polite" aria-label="Percakapan">
          <Link href={conversation.viewerIsSeller ? `/marketplace/jual/${listing.slug}` : `/marketplace/${listing.slug}`} className={styles.embedCard}>
            <ListingPhoto src={listing.photoUrl} alt={`Foto ${listing.title}`} className={base.historyThumb} />
            <div className={base.historyBody}>
              <p className={base.historyTitle}>{listing.title}</p>
              <p className={base.historyPrice}>{formatRupiah(listing.price)}</p>
              <p className={base.historyMeta}>{listing.location}</p>
              <p className={base.historyMeta}>{AVAILABILITY_LABELS[listing.availability]}</p>
            </div>
          </Link>

          {messages.length === 0 && (
            <p className={base.note}>Mulai percakapan dengan {conversation.partnerName}. Tanyakan kondisi barang atau atur pertemuan.</p>
          )}

          {messages.map((message, index) => {
            const newDay = index === 0 || dayKey(messages[index - 1].createdAt) !== dayKey(message.createdAt);
            return (
              <div key={message.id} style={{ display: "contents" }}>
                {newDay && <div className={styles.dateDivider}>{formatLongDate(message.createdAt)}</div>}
                {message.isSystem ? (
                  <p className={styles.systemMessage}>{message.text}</p>
                ) : (
                  <div className={`${styles.msgRow} ${message.isMine ? styles.msgRowOwn : ""}`}>
                    <Avatar name={message.senderName} src={message.senderPhoto} size={40} />
                    <div className={styles.msgMain}>
                      <div className={styles.msgMeta}>
                        <span className={styles.msgName}>{message.isMine ? "Anda" : message.senderName}</span>
                        <span className={styles.msgTime}>{formatTime(message.createdAt)}</span>
                      </div>
                      {message.kind === "OFFER" && message.offerAmount !== null ? (
                        <p className={styles.offerBubble}>
                          Tawaran harga <strong>{formatRupiah(message.offerAmount)}</strong>
                        </p>
                      ) : (
                        <>
                          {message.imageUrl &&
                            (isVideoMediaUrl(message.imageUrl) ? (
                              <video
                                src={message.imageUrl}
                                controls
                                playsInline
                                preload="metadata"
                                style={{ display: "block", maxWidth: "100%", maxHeight: 260, borderRadius: 10, marginTop: 4 }}
                              />
                            ) : (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={message.imageUrl}
                                alt={isGifMediaUrl(message.imageUrl) ? "GIF" : "Lampiran chat"}
                                style={{ display: "block", maxWidth: "100%", maxHeight: 260, borderRadius: 10, marginTop: 4 }}
                                loading="lazy"
                              />
                            ))}
                          {message.text && <p className={styles.msgText}>{message.text}</p>}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {error && <p className={base.error} role="alert" style={{ padding: "0 14px" }}>{error}</p>}

        <form className={styles.composer} onSubmit={(event) => { event.preventDefault(); send(); }}>
          <input
            className={styles.composerInput}
            value={draft}
            maxLength={MAX_MESSAGE_LENGTH}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Ketik Pesan"
            aria-label="Ketik pesan"
          />
          <button type="submit" className={styles.composerBtn} aria-label="Kirim pesan" disabled={pending || draft.trim() === ""}>
            <Send size={20} aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
