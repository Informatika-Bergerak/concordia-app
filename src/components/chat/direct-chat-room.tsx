"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Image as ImageIcon,
  ImagePlus,
  LoaderCircle,
  MessageCircle,
  MoreVertical,
  Pencil,
  Reply,
  Search,
  Send,
  Trash2,
  Video,
  X,
} from "lucide-react";
import type { GiphyGifResult } from "@/app/api/giphy/route";
import { Avatar } from "@/components/ui/avatar";
import { useRealtimeRefresh } from "@/lib/realtime/use-realtime";
import { uploadFile } from "@/lib/uploads/client";
import { UPLOAD_RULES } from "@/lib/uploads/config";
import {
  deleteDirectMessageAction,
  editDirectMessageAction,
  sendDirectMessageAction,
  sendDirectMessageToUserAction,
} from "@/modules/chat/actions";
import {
  canEditDirectMessage,
  formatDirectWithReply,
  formatMessagePreview,
  isGifMediaUrl,
  isVideoMediaUrl,
  parseDirectReply,
  type DirectReplyMeta,
} from "@/modules/chat/rules";
import type { DirectChatMessageItem, DirectConversationDetail } from "@/modules/chat/types";
import styles from "./chat.module.css";

const GIF_CATEGORIES = [
  { label: "Trending", query: "" },
  { label: "Haha", query: "haha" },
  { label: "Love", query: "love" },
  { label: "Kaget", query: "shocked" },
  { label: "Sedih", query: "sad" },
  { label: "Setuju", query: "agree" },
] as const;

type DirectChatRoomProps = {
  initialConversation: DirectConversationDetail;
  currentUserId: number;
};

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

function formatDateSeparator(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const startNow = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startMsg = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startNow - startMsg) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Hari ini";
  if (diffDays === 1) return "Kemarin";
  return d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function isSameDay(aIso: string, bIso: string): boolean {
  const a = new Date(aIso);
  const b = new Date(bIso);
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function DirectChatRoom({ initialConversation, currentUserId }: DirectChatRoomProps) {
  const [conversation, setConversation] = useState(initialConversation);
  const [text, setText] = useState("");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaKind, setMediaKind] = useState<"image" | "video" | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [gifQuery, setGifQuery] = useState("");
  const [gifResults, setGifResults] = useState<GiphyGifResult[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifError, setGifError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<DirectReplyMeta | null>(null);
  const [editingTarget, setEditingTarget] = useState<{
    id: number;
    reply: DirectReplyMeta | null;
  } | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const router = useRouter();
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const attachWrapRef = useRef<HTMLDivElement>(null);
  const gifPickerRef = useRef<HTMLDivElement>(null);
  const gifBtnRef = useRef<HTMLButtonElement>(null);
  const gifSearchRef = useRef<HTMLInputElement>(null);

  useRealtimeRefresh([], {
    includeUser: true,
    enabled: conversation.id !== null,
    types: ["dm."],
    filter: (event) => !event.data?.conversationId || event.data.conversationId === conversation.id,
  });

  useEffect(() => {
    setConversation(initialConversation);
  }, [initialConversation]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversation.messages.length]);

  useEffect(() => {
    return () => {
      if (mediaPreview) URL.revokeObjectURL(mediaPreview);
    };
  }, [mediaPreview]);

  useEffect(() => {
    if (!showAttachMenu && !showGifPicker && menuOpenId === null) return;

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
      if (menuOpenId !== null && !target.closest("[data-msg-menu]")) {
        setMenuOpenId(null);
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setShowAttachMenu(false);
        setShowGifPicker(false);
        setMenuOpenId(null);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [showAttachMenu, showGifPicker, menuOpenId]);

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

  async function submitPayload(rawContent: string, imageUrl?: string) {
    const content = formatDirectWithReply(rawContent, replyTo);
    if (conversation.id === null) {
      const res = await sendDirectMessageToUserAction({
        recipientId: conversation.partner.id,
        content,
        imageUrl,
      });
      if (!res.ok) {
        setError(res.error);
        return false;
      }
      setText("");
      setReplyTo(null);
      clearMedia();
      router.replace(`/chat/${res.conversationId}`);
      return true;
    }

    const res = await sendDirectMessageAction({
      conversationId: conversation.id,
      content,
      imageUrl,
    });
    if (!res.ok) {
      setError(res.error);
      return false;
    }
    setText("");
    setReplyTo(null);
    clearMedia();
    router.refresh();
    return true;
  }

  async function handleSelectGif(gif: GiphyGifResult) {
    if (isSubmitting) return;
    setShowGifPicker(false);
    setError(null);
    setIsSubmitting(true);
    try {
      await submitPayload(text.trim(), gif.url);
      inputRef.current?.focus();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    const trimmed = text.trim();

    if (editingTarget && conversation.id !== null) {
      if (!trimmed) {
        setError("Pesan tidak boleh kosong.");
        return;
      }
      setIsSubmitting(true);
      try {
        const res = await editDirectMessageAction({
          conversationId: conversation.id,
          messageId: editingTarget.id,
          content: formatDirectWithReply(trimmed, editingTarget.reply),
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setEditingTarget(null);
        setText("");
        router.refresh();
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!trimmed && !mediaFile) return;

    setIsSubmitting(true);
    try {
      let uploadedUrl: string | undefined;
      if (mediaFile) {
        const uploaded = await uploadFile(mediaFile, "directChat");
        uploadedUrl = uploaded.url;
      }
      await submitPayload(trimmed, uploadedUrl);
      inputRef.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim pesan.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteMessage(messageId: number) {
    if (conversation.id === null || isSubmitting) return;
    setMenuOpenId(null);
    setError(null);
    const res = await deleteDirectMessageAction({
      conversationId: conversation.id,
      messageId,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  function startReply(msg: DirectChatMessageItem) {
    setMenuOpenId(null);
    setEditingTarget(null);
    setReplyTo({
      id: msg.id,
      senderName: msg.isMine ? "Anda" : conversation.partner.name,
      preview: formatMessagePreview(msg.content, msg.imageUrl).slice(0, 80),
    });
    inputRef.current?.focus();
  }

  function startEdit(msg: DirectChatMessageItem) {
    setMenuOpenId(null);
    setReplyTo(null);
    const parsed = parseDirectReply(msg.content);
    setEditingTarget({ id: msg.id, reply: parsed.reply });
    setText(parsed.body);
    inputRef.current?.focus();
  }

  function scrollToMessage(id: number) {
    const el = document.getElementById(`dm-msg-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMsgId(id);
    window.setTimeout(() => setHighlightedMsgId((prev) => (prev === id ? null : prev)), 1400);
  }

  const { partner, messages, isFriend } = conversation;

  return (
    <section className={styles.roomPage} aria-label={`Chat dengan ${partner.name}`}>
      <header className={styles.roomHeader}>
        <Link href="/chat" className={styles.backBtn} aria-label="Kembali ke daftar chat">
          <ArrowLeft size={20} />
        </Link>
        <Link href={`/profil/${partner.id}`} className={styles.partnerLink}>
          <Avatar name={partner.name} src={partner.fotoProfil} size={38} />
          <span className={styles.partnerInfo}>
            <span className={styles.partnerName}>{partner.name}</span>
            <span className={styles.partnerSub}>
              {isFriend ? "Teman · " : ""}@{partner.username}
              {partner.jurusan ? ` · ${partner.jurusan}` : ""}
            </span>
          </span>
        </Link>
      </header>

      <div className={styles.messages}>
        {messages.length === 0 ? (
          <div className={styles.messagesEmpty}>
            <MessageCircle size={32} />
            <strong>Mulai percakapan dengan {partner.name}</strong>
            <span>Kirim pesan teks, foto, video, atau GIF di bawah ini.</span>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const showDate = idx === 0 || !isSameDay(messages[idx - 1].createdAt, msg.createdAt);
            const { reply, body } = parseDirectReply(msg.content);
            const editable = canEditDirectMessage(
              { senderId: msg.senderId, deletedAt: null, createdAt: new Date(msg.createdAt) },
              currentUserId,
            );
            const canDelete = msg.isMine && conversation.id !== null;

            return (
              <div key={msg.id}>
                {showDate && <div className={styles.dateDivider}>{formatDateSeparator(msg.createdAt)}</div>}
                <div
                  id={`dm-msg-${msg.id}`}
                  className={`${styles.msgRow} ${msg.isMine ? styles.msgRowOwn : styles.msgRowOther}`}
                >
                  {msg.isMine && (
                    <div className={styles.msgActionsWrap} data-msg-menu>
                      <button
                        type="button"
                        className={styles.msgMenuBtn}
                        aria-label="Opsi pesan"
                        onClick={() => setMenuOpenId((prev) => (prev === msg.id ? null : msg.id))}
                      >
                        <MoreVertical size={15} />
                      </button>
                      {menuOpenId === msg.id && (
                        <div className={`${styles.msgMenuPopover} ${styles.msgMenuOwn}`} role="menu">
                          <button type="button" role="menuitem" onClick={() => startReply(msg)}>
                            <Reply size={14} /> Balas
                          </button>
                          {editable && (
                            <button type="button" role="menuitem" onClick={() => startEdit(msg)}>
                              <Pencil size={14} /> Edit
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              role="menuitem"
                              className={styles.msgMenuDanger}
                              onClick={() => handleDeleteMessage(msg.id)}
                            >
                              <Trash2 size={14} /> Hapus
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div
                    className={`${styles.msgBubble} ${msg.isMine ? styles.msgBubbleOwn : styles.msgBubbleOther} ${
                      msg.imageUrl && !body.trim() && !reply ? styles.msgBubbleMediaOnly : ""
                    } ${
                      highlightedMsgId === msg.id ? styles.msgHighlighted : ""
                    }`}
                  >
                    {reply && (
                      <button
                        type="button"
                        className={styles.replyQuote}
                        onClick={() => scrollToMessage(reply.id)}
                      >
                        <strong>{reply.senderName}</strong>
                        <span>{reply.preview}</span>
                      </button>
                    )}

                    {msg.imageUrl &&
                      (isVideoMediaUrl(msg.imageUrl) ? (
                        <video src={msg.imageUrl} controls playsInline preload="metadata" className={styles.msgMedia} />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={msg.imageUrl}
                          alt={isGifMediaUrl(msg.imageUrl) ? "GIF" : "Lampiran chat"}
                          className={styles.msgMedia}
                          loading="lazy"
                        />
                      ))}

                    {body.trim().length > 0 && <span>{body}</span>}

                    <div className={styles.msgFooter}>
                      {msg.isEdited && <span>(diedit)</span>}
                      <time>{formatTime(msg.createdAt)}</time>
                    </div>
                  </div>

                  {!msg.isMine && (
                    <div className={styles.msgActionsWrap} data-msg-menu>
                      <button
                        type="button"
                        className={styles.msgMenuBtn}
                        aria-label="Opsi pesan"
                        onClick={() => setMenuOpenId((prev) => (prev === msg.id ? null : msg.id))}
                      >
                        <MoreVertical size={15} />
                      </button>
                      {menuOpenId === msg.id && (
                        <div className={`${styles.msgMenuPopover} ${styles.msgMenuOther}`} role="menu">
                          <button type="button" role="menuitem" onClick={() => startReply(msg)}>
                            <Reply size={14} /> Balas
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <div className={styles.composerWrap}>
        {replyTo && (
          <div className={styles.contextBar}>
            <div className={styles.contextBarCopy}>
              <strong>Membalas {replyTo.senderName}</strong>
              <span>{replyTo.preview}</span>
            </div>
            <button type="button" className={styles.contextBarClose} onClick={() => setReplyTo(null)} aria-label="Batal balas">
              <X size={15} />
            </button>
          </div>
        )}

        {editingTarget && (
          <div className={styles.contextBar}>
            <div className={styles.contextBarCopy}>
              <strong>Mengedit pesan</strong>
              <span>Tekan simpan untuk memperbarui pesan</span>
            </div>
            <button
              type="button"
              className={styles.contextBarClose}
              onClick={() => {
                setEditingTarget(null);
                setText("");
              }}
              aria-label="Batal edit"
            >
              <X size={15} />
            </button>
          </div>
        )}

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

          {!editingTarget && (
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
          )}

          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={editingTarget ? "Edit pesan..." : `Kirim pesan ke ${partner.name}...`}
            className={styles.composerInput}
            disabled={isSubmitting}
          />

          <button
            type="submit"
            className={styles.sendBtn}
            disabled={isSubmitting || (!text.trim() && !mediaFile)}
            aria-label={editingTarget ? "Simpan perubahan" : "Kirim pesan"}
          >
            {isSubmitting ? (
              <LoaderCircle size={18} className="animate-spin" />
            ) : editingTarget ? (
              <Check size={18} />
            ) : (
              <Send size={18} />
            )}
          </button>
        </form>
      </div>
    </section>
  );
}
