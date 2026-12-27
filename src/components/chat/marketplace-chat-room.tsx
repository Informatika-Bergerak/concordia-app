"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  Image as ImageIcon,
  ImagePlus,
  LoaderCircle,
  MessageCircle,
  Search,
  Send,
  Video,
  X,
} from "lucide-react";
import type { GiphyGifResult } from "@/app/api/giphy/route";
import { ListingPhoto } from "@/components/marketplace/listing-photo";
import { Avatar } from "@/components/ui/avatar";
import { useRealtimeRefresh } from "@/lib/realtime/use-realtime";
import { uploadFile } from "@/lib/uploads/client";
import { UPLOAD_RULES } from "@/lib/uploads/config";
import { isGifMediaUrl, isVideoMediaUrl } from "@/modules/chat/rules";
import { sendMessageAction } from "@/modules/marketplace/chat-actions";
import { AVAILABILITY_LABELS, MAX_MESSAGE_LENGTH } from "@/modules/marketplace/constants";
import type { ConversationDetail } from "@/modules/marketplace/engagement-types";
import { dayKey, formatLongDate, formatRupiah, formatTime } from "@/modules/marketplace/format";
import styles from "./chat.module.css";

const GIF_CATEGORIES = [
  { label: "Trending", query: "" },
  { label: "Haha", query: "haha" },
  { label: "Love", query: "love" },
  { label: "Kaget", query: "shocked" },
  { label: "Sedih", query: "sad" },
  { label: "Setuju", query: "agree" },
] as const;

type Props = {
  conversation: ConversationDetail;
};

const REFRESH_INTERVAL = 6000;

export function MarketplaceChatRoom({ conversation }: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaKind, setMediaKind] = useState<"image" | "video" | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [gifQuery, setGifQuery] = useState("");
  const [gifResults, setGifResults] = useState<GiphyGifResult[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifError, setGifError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const attachWrapRef = useRef<HTMLDivElement>(null);
  const gifPickerRef = useRef<HTMLDivElement>(null);
  const gifBtnRef = useRef<HTMLButtonElement>(null);
  const gifSearchRef = useRef<HTMLInputElement>(null);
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

  useEffect(() => {
    return () => {
      if (mediaPreview) URL.revokeObjectURL(mediaPreview);
    };
  }, [mediaPreview]);

  useEffect(() => {
    if (!showAttachMenu && !showGifPicker) return;

    function onPointerDown(e: PointerEvent) {
      const target = e.target as HTMLElement;
      if (showAttachMenu && !attachWrapRef.current?.contains(target)) setShowAttachMenu(false);
      if (
        showGifPicker &&
        !gifPickerRef.current?.contains(target) &&
        !gifBtnRef.current?.contains(target)
      ) {
        setShowGifPicker(false);
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setShowAttachMenu(false);
        setShowGifPicker(false);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [showAttachMenu, showGifPicker]);

  useEffect(() => {
    if (!showGifPicker) return;
    window.setTimeout(() => gifSearchRef.current?.focus(), 0);
    const controller = new AbortController();
    const query = gifQuery.trim();
    const timer = window.setTimeout(async () => {
      setGifLoading(true);
      setGifError(null);
      try {
        const url = query ? `/api/giphy?q=${encodeURIComponent(query)}` : "/api/giphy";
        const res = await fetch(url, { signal: controller.signal });
        const data = (await res.json().catch(() => null)) as { gifs?: GiphyGifResult[]; error?: string } | null;
        if (!res.ok) {
          setGifResults([]);
          setGifError(data?.error ?? "Gagal memuat GIF.");
          return;
        }
        setGifResults(data?.gifs ?? []);
      } catch (err) {
        if (controller.signal.aborted) return;
        setGifResults([]);
        setGifError(err instanceof Error ? err.message : "Gagal memuat GIF.");
      } finally {
        if (!controller.signal.aborted) setGifLoading(false);
      }
    }, query ? 240 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [gifQuery, showGifPicker]);

  function clearMedia() {
    setMediaFile(null);
    setMediaKind(null);
    setMediaPreview(null);
    if (imageInputRef.current) imageInputRef.current.value = "";
    if (videoInputRef.current) videoInputRef.current.value = "";
  }

  function handleMediaChange(e: React.ChangeEvent<HTMLInputElement>, kind: "image" | "video") {
    const file = e.target.files?.[0];
    if (!file) return;
    const rule = UPLOAD_RULES[kind];
    if (!rule.mimes.includes(file.type)) {
      setError(`Format ${kind === "image" ? "foto" : "video"} harus ${rule.label}.`);
      e.target.value = "";
      return;
    }
    if (file.size > rule.maxBytes) {
      setError(`Ukuran ${kind === "image" ? "foto" : "video"} maksimal ${Math.round(rule.maxBytes / 1024 / 1024)} MB.`);
      e.target.value = "";
      return;
    }
    setError(null);
    setMediaFile(file);
    setMediaKind(kind);
    setMediaPreview(URL.createObjectURL(file));
    setShowAttachMenu(false);
  }

  async function submitPayload(text: string, imageUrl?: string) {
    if (conversation.id === null) return false;
    const result = await sendMessageAction({
      conversationId: conversation.id,
      text,
      imageUrl,
    });
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    setDraft("");
    clearMedia();
    router.refresh();
    return true;
  }

  async function handleSelectGif(gif: GiphyGifResult) {
    if (isSubmitting || conversation.id === null) return;
    setShowGifPicker(false);
    setError(null);
    setIsSubmitting(true);
    try {
      await submitPayload(draft.trim(), gif.url);
      inputRef.current?.focus();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSubmitting || conversation.id === null) return;
    const text = draft.trim();
    if (!text && !mediaFile) return;

    setError(null);
    setIsSubmitting(true);
    try {
      let uploadedUrl: string | undefined;
      if (mediaFile) {
        const uploaded = await uploadFile(mediaFile, "marketplaceChat");
        uploadedUrl = uploaded.url;
      }
      await submitPayload(text, uploadedUrl);
      inputRef.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim pesan.");
    } finally {
      setIsSubmitting(false);
    }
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
            <span>Tanyakan kondisi barang, kirim foto/video, atau atur pertemuan.</span>
          </div>
        ) : (
          messages.map((message, index) => {
            const showDate = index === 0 || dayKey(messages[index - 1].createdAt) !== dayKey(message.createdAt);
            return (
              <div key={message.id}>
                {showDate && <div className={styles.dateDivider}>{formatLongDate(message.createdAt)}</div>}
                <div className={`${styles.msgRow} ${message.isMine ? styles.msgRowOwn : styles.msgRowOther}`}>
                  <div
                    className={`${styles.msgBubble} ${message.isMine ? styles.msgBubbleOwn : styles.msgBubbleOther} ${
                      message.imageUrl && !message.text?.trim() ? styles.msgBubbleMediaOnly : ""
                    }`}
                  >
                    {message.kind === "OFFER" && message.offerAmount !== null ? (
                      <>
                        <span className={styles.mpOfferLabel}>Tawaran harga</span>
                        <span className={styles.mpOfferValue}>{formatRupiah(message.offerAmount)}</span>
                      </>
                    ) : (
                      <>
                        {message.imageUrl &&
                          (isVideoMediaUrl(message.imageUrl) ? (
                            <video
                              src={message.imageUrl}
                              controls
                              playsInline
                              preload="metadata"
                              className={styles.msgMedia}
                            />
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={message.imageUrl}
                              alt={isGifMediaUrl(message.imageUrl) ? "GIF" : "Lampiran chat"}
                              className={styles.msgMedia}
                              loading="lazy"
                            />
                          ))}
                        {message.text && message.text.trim().length > 0 && <span>{message.text}</span>}
                      </>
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
        {mediaPreview && (
          <div className={styles.mediaPreviewBar}>
            {mediaKind === "video" ? (
              <video src={mediaPreview} className={styles.mediaPreviewThumb} muted />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaPreview} alt="Pratinjau media" className={styles.mediaPreviewThumb} />
            )}
            <span style={{ flex: 1, fontSize: 12, color: "var(--ink-muted)" }}>{mediaFile?.name}</span>
            <button type="button" className={styles.contextBarClose} onClick={clearMedia} aria-label="Hapus media">
              <X size={15} />
            </button>
          </div>
        )}

        {error && (
          <p className={styles.errorBar} role="alert">
            {error}
          </p>
        )}

        {showGifPicker && (
          <div ref={gifPickerRef} className={styles.gifPopover}>
            <label className={styles.modalSearch} style={{ margin: 0 }}>
              <Search size={14} />
              <input
                ref={gifSearchRef}
                type="search"
                value={gifQuery}
                onChange={(e) => setGifQuery(e.target.value)}
                placeholder="Cari GIF di Giphy..."
                aria-label="Cari GIF"
              />
            </label>
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
              {GIF_CATEGORIES.map((cat) => (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => setGifQuery(cat.query)}
                  style={{
                    padding: "4px 8px",
                    borderRadius: 999,
                    border: "1px solid var(--line)",
                    background: gifQuery === cat.query ? "var(--brand-primary)" : "#f5f2f4",
                    color: gifQuery === cat.query ? "#fff" : "var(--ink)",
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            {gifError && <p className={styles.errorBar}>{gifError}</p>}
            <div className={styles.gifGrid}>
              {gifLoading ? (
                <div style={{ gridColumn: "1 / -1", padding: 20, textAlign: "center", fontSize: 12 }}>
                  Memuat GIF...
                </div>
              ) : (
                gifResults.map((gif) => (
                  <button
                    key={gif.id}
                    type="button"
                    className={styles.gifItem}
                    onClick={() => handleSelectGif(gif)}
                    title={gif.title}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={gif.previewUrl} alt={gif.title} loading="lazy" />
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <form className={styles.composer} onSubmit={handleSubmit}>
          <input
            ref={imageInputRef}
            type="file"
            accept={UPLOAD_RULES.image.mimes.join(",")}
            className={styles.hiddenInput}
            onChange={(e) => handleMediaChange(e, "image")}
          />
          <input
            ref={videoInputRef}
            type="file"
            accept={UPLOAD_RULES.video.mimes.join(",")}
            className={styles.hiddenInput}
            onChange={(e) => handleMediaChange(e, "video")}
          />

          <div ref={attachWrapRef} className={styles.attachWrap}>
            <button
              type="button"
              className={styles.iconActionBtn}
              onClick={() => {
                setShowAttachMenu((v) => !v);
                setShowGifPicker(false);
              }}
              aria-label="Lampirkan media"
            >
              <ImagePlus size={18} />
            </button>
            <button
              ref={gifBtnRef}
              type="button"
              className={styles.iconActionBtn}
              onClick={() => {
                setShowGifPicker((v) => !v);
                setShowAttachMenu(false);
              }}
              aria-label="Pilih GIF"
            >
              GIF
            </button>
            {showAttachMenu && (
              <div className={styles.attachMenu}>
                <button type="button" onClick={() => imageInputRef.current?.click()}>
                  <ImageIcon size={16} /> Foto
                </button>
                <button type="button" onClick={() => videoInputRef.current?.click()}>
                  <Video size={16} /> Video
                </button>
              </div>
            )}
          </div>

          <input
            ref={inputRef}
            className={styles.composerInput}
            value={draft}
            maxLength={MAX_MESSAGE_LENGTH}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={`Kirim pesan ke ${conversation.partnerName}...`}
            aria-label="Ketik pesan"
            disabled={isSubmitting}
          />
          <button
            type="submit"
            className={styles.sendBtn}
            aria-label="Kirim pesan"
            disabled={isSubmitting || (!draft.trim() && !mediaFile)}
          >
            {isSubmitting ? <LoaderCircle size={17} className="animate-spin" /> : <Send size={17} aria-hidden="true" />}
          </button>
        </form>
      </div>
    </section>
  );
}
