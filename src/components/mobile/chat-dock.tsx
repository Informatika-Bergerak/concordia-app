"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  ImagePlus,
  LoaderCircle,
  MessageCircle,
  Search,
  Send,
  Users,
  X,
} from "lucide-react";
import type { GiphyGifResult } from "@/app/api/giphy/route";
import { Avatar } from "@/components/ui/avatar";
import { useRealtime } from "@/lib/realtime/use-realtime";
import { uploadFile } from "@/lib/uploads/client";
import { UPLOAD_RULES } from "@/lib/uploads/config";
import { getDirectThreadAction, sendDirectMessageToUserAction } from "@/modules/chat/actions";
import { isGifMediaUrl, isVideoMediaUrl, parseDirectReply } from "@/modules/chat/rules";
import type { DirectChatMessageItem, DirectConversationSummary } from "@/modules/chat/types";
import type { FriendPerson } from "@/modules/friends/types";
import { sendGroupMessageAction } from "@/modules/group/actions";
import styles from "./mobile-shell.module.css";

type DockGroupSummary = {
  id: number;
  name: string;
  photo: string | null;
  memberCount: number;
  createdAt: string;
  lastMessage: {
    content: string;
    senderName: string;
    createdAt: string;
  } | null;
};

type DockGroupMessage = {
  id: number;
  content: string;
  imageUrl: string | null;
  createdAt: string;
  senderId: number;
  senderName: string;
  isSystem: boolean;
  isMine: boolean;
};

type DockTab = "all" | "direct" | "group";

type ActiveThread =
  | {
      kind: "direct";
      partner: { id: number; name: string; fotoProfil: string | null };
      conversationId: number | null;
    }
  | {
      kind: "group";
      group: DockGroupSummary;
    };

type ChatDockProps = {
  people: Pick<FriendPerson, "id" | "name" | "fotoProfil" | "relation">[];
};

export function ChatDock({ people }: ChatDockProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<DockTab>("all");
  const [conversations, setConversations] = useState<DirectConversationSummary[]>([]);
  const [groups, setGroups] = useState<DockGroupSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const [activeThread, setActiveThread] = useState<ActiveThread | null>(null);
  const [directMessages, setDirectMessages] = useState<DirectChatMessageItem[]>([]);
  const [groupMessages, setGroupMessages] = useState<DockGroupMessage[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaKind, setMediaKind] = useState<"image" | "video" | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null);

  const [showGifPicker, setShowGifPicker] = useState(false);
  const [gifQuery, setGifQuery] = useState("");
  const [gifResults, setGifResults] = useState<GiphyGifResult[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifError, setGifError] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const gifPickerRef = useRef<HTMLDivElement>(null);
  const gifBtnRef = useRef<HTMLButtonElement>(null);

  const loadDockList = useCallback(async () => {
    setLoadingList(true);
    try {
      const response = await fetch("/api/chat/dock", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as {
        conversations?: DirectConversationSummary[];
        groups?: DockGroupSummary[];
      };
      setConversations(Array.isArray(data.conversations) ? data.conversations : []);
      setGroups(Array.isArray(data.groups) ? data.groups : []);
    } catch {
      // Abaikan kegagalan sementara saat memuat daftar
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadDirectThread = useCallback(async (partnerId: number) => {
    setLoadingThread(true);
    setError(null);
    try {
      const thread = await getDirectThreadAction(partnerId);
      setActiveThread((current) =>
        current?.kind === "direct" && current.partner.id === partnerId
          ? { ...current, conversationId: thread.conversationId }
          : current,
      );
      setDirectMessages(thread.messages);
    } catch {
      setError("Gagal memuat percakapan.");
    } finally {
      setLoadingThread(false);
    }
  }, []);

  const loadGroupThread = useCallback(async (groupId: number) => {
    setLoadingThread(true);
    setError(null);
    try {
      const response = await fetch(`/api/chat/dock/group/${groupId}`, { cache: "no-store" });
      if (!response.ok) {
        setError("Gagal memuat pesan grup.");
        return;
      }
      const data = (await response.json()) as { messages?: DockGroupMessage[] };
      setGroupMessages(Array.isArray(data.messages) ? data.messages : []);
    } catch {
      setError("Gagal memuat pesan grup.");
    } finally {
      setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    void loadDockList();
  }, [loadDockList]);

  useEffect(() => {
    if (open) {
      void loadDockList();
    }
  }, [open, loadDockList]);

  useEffect(() => {
    if (!activeThread) return;
    if (activeThread.kind === "direct") {
      void loadDirectThread(activeThread.partner.id);
    } else {
      void loadGroupThread(activeThread.group.id);
    }
  }, [activeThread, loadDirectThread, loadGroupThread]);

  const messageCount =
    activeThread?.kind === "direct"
      ? directMessages.length
      : activeThread?.kind === "group"
        ? groupMessages.length
        : 0;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messageCount]);

  useEffect(() => {
    if (!mediaFile) {
      setMediaPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(mediaFile);
    setMediaPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [mediaFile]);

  useEffect(() => {
    if (!showGifPicker) return;
    function handleOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (!gifPickerRef.current?.contains(target) && !gifBtnRef.current?.contains(target)) {
        setShowGifPicker(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [showGifPicker]);

  useEffect(() => {
    if (!showGifPicker) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setGifLoading(true);
      setGifError(null);
      try {
        const query = gifQuery.trim();
        const url = query ? `/api/giphy?q=${encodeURIComponent(query)}` : "/api/giphy";
        const res = await fetch(url, { signal: controller.signal });
        const data = (await res.json().catch(() => null)) as {
          gifs?: GiphyGifResult[];
          error?: string;
        } | null;
        if (!res.ok) {
          setGifError(data?.error ?? "Gagal memuat GIF.");
          setGifResults([]);
          return;
        }
        setGifResults(data?.gifs ?? []);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setGifError("Gagal terhubung ke GIPHY.");
        }
      } finally {
        setGifLoading(false);
      }
    }, gifQuery.trim() ? 300 : 0);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [gifQuery, showGifPicker]);

  useRealtime(
    [],
    (event) => {
      if (event.type.startsWith("dm.") || event.type.startsWith("chat.") || event.type === "resync") {
        void loadDockList();
      }
      if (activeThread?.kind === "direct") {
        if (!event.type.startsWith("dm.") && event.type !== "resync") return;
        if (
          activeThread.conversationId &&
          event.data?.conversationId &&
          event.data.conversationId !== activeThread.conversationId
        ) {
          return;
        }
        void loadDirectThread(activeThread.partner.id);
      }
    },
    { includeUser: true, enabled: open || Boolean(activeThread) },
  );

  useEffect(() => {
    if (activeThread?.kind !== "group") return;
    const groupId = activeThread.group.id;
    const source = new EventSource(`/api/groups/${groupId}/events`);
    source.onmessage = () => {
      void loadGroupThread(groupId);
      void loadDockList();
    };
    return () => {
      source.close();
    };
  }, [activeThread, loadGroupThread, loadDockList]);

  function clearMedia() {
    setMediaFile(null);
    setMediaKind(null);
    if (mediaInputRef.current) mediaInputRef.current.value = "";
  }

  function closeWindowOnly() {
    setActiveThread(null);
    setDirectMessages([]);
    setGroupMessages([]);
    setError(null);
    setDraft("");
    clearMedia();
    setShowGifPicker(false);
  }

  function closeAll() {
    closeWindowOnly();
    setOpen(false);
  }

  function backToList() {
    closeWindowOnly();
    setOpen(true);
  }

  function handleMediaChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const isImage = UPLOAD_RULES.image.mimes.includes(file.type);
    const isVideo = UPLOAD_RULES.video.mimes.includes(file.type);
    if (!isImage && !isVideo) {
      setError(`Format harus ${UPLOAD_RULES.image.label} atau ${UPLOAD_RULES.video.label}.`);
      event.target.value = "";
      return;
    }
    const kind: "image" | "video" = isVideo ? "video" : "image";
    const rule = UPLOAD_RULES[kind];
    if (file.size > rule.maxBytes) {
      setError(`Ukuran ${kind === "image" ? "foto" : "video"} maksimal ${Math.round(rule.maxBytes / 1024 / 1024)} MB.`);
      event.target.value = "";
      return;
    }
    setError(null);
    setShowGifPicker(false);
    setMediaFile(file);
    setMediaKind(kind);
  }

  async function submitPayload(content: string, imageUrl?: string) {
    if (!activeThread) return;
    if (activeThread.kind === "direct") {
      const res = await sendDirectMessageToUserAction({
        recipientId: activeThread.partner.id,
        content,
        imageUrl,
      });
      if (!res.ok) {
        setError(res.error);
        return false;
      }
      setActiveThread((current) =>
        current?.kind === "direct" ? { ...current, conversationId: res.conversationId } : current,
      );
      await Promise.all([loadDirectThread(activeThread.partner.id), loadDockList()]);
      return true;
    }

    const res = await sendGroupMessageAction({
      groupId: activeThread.group.id,
      content,
      imageUrl,
    });
    if (!res.ok) {
      setError(res.error);
      return false;
    }
    await Promise.all([loadGroupThread(activeThread.group.id), loadDockList()]);
    return true;
  }

  async function handleSelectGif(gif: GiphyGifResult) {
    if (!activeThread || sending) return;
    setShowGifPicker(false);
    setSending(true);
    setError(null);
    try {
      const ok = await submitPayload(draft.trim(), gif.url);
      if (ok) {
        setDraft("");
        clearMedia();
      }
    } catch {
      setError("Gagal mengirim GIF.");
    } finally {
      setSending(false);
    }
  }

  async function handleSend(event: React.FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!activeThread || (!content && !mediaFile) || sending) return;

    setSending(true);
    setError(null);
    try {
      let uploadedUrl: string | undefined;
      if (mediaFile) {
        const uploaded = await uploadFile(
          mediaFile,
          activeThread.kind === "direct" ? "directChat" : "groupChat",
        );
        uploadedUrl = uploaded.url;
      }
      const ok = await submitPayload(content, uploadedUrl);
      if (ok) {
        setDraft("");
        clearMedia();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim pesan.");
    } finally {
      setSending(false);
    }
  }

  const totalUnread = useMemo(
    () => conversations.reduce((sum, item) => sum + item.unread, 0),
    [conversations],
  );

  const suggestedPeople = useMemo(() => {
    const existingIds = new Set(conversations.map((item) => item.partner.id));
    return people.filter((person) => !existingIds.has(person.id));
  }, [conversations, people]);

  const combinedItems = useMemo(() => {
    const directItems = conversations.map((item) => ({
      key: `direct-${item.id}`,
      kind: "direct" as const,
      sortTime: Date.parse(item.lastMessageAt) || 0,
      conversation: item,
    }));
    const groupItems = groups.map((group) => ({
      key: `group-${group.id}`,
      kind: "group" as const,
      sortTime: Date.parse(group.lastMessage?.createdAt ?? group.createdAt) || 0,
      group,
    }));

    const filtered =
      tab === "direct" ? directItems : tab === "group" ? groupItems : [...directItems, ...groupItems];
    return filtered.sort((a, b) => b.sortTime - a.sortTime);
  }, [conversations, groups, tab]);

  const fullChatHref = activeThread
    ? activeThread.kind === "direct"
      ? activeThread.conversationId
        ? `/chat/${activeThread.conversationId}`
        : `/chat/baru?to=${activeThread.partner.id}`
      : `/grup/${activeThread.group.id}`
    : "/chat";

  return (
    <>
      {activeThread && (
        <section
          className={styles.chatWindow}
          aria-label={
            activeThread.kind === "direct"
              ? `Chat dengan ${activeThread.partner.name}`
              : `Chat grup ${activeThread.group.name}`
          }
        >
          <header className={styles.chatWindowHeader}>
            <div className={styles.chatHeaderLeft}>
              <button type="button" className={styles.chatIconButton} onClick={backToList} aria-label="Kembali ke daftar chat">
                <ArrowLeft size={16} />
              </button>
              <div className={styles.chatContact}>
                <Avatar
                  name={activeThread.kind === "direct" ? activeThread.partner.name : activeThread.group.name}
                  src={activeThread.kind === "direct" ? activeThread.partner.fotoProfil : activeThread.group.photo}
                  size={34}
                />
                <span className={styles.chatContactText}>
                  <strong>
                    {activeThread.kind === "direct" ? activeThread.partner.name : activeThread.group.name}
                  </strong>
                  <small>
                    {activeThread.kind === "direct"
                      ? "Chat pribadi"
                      : `Grup · ${activeThread.group.memberCount} anggota`}
                  </small>
                </span>
              </div>
            </div>
            <div className={styles.chatWindowActions}>
              <Link
                href={fullChatHref}
                className={styles.chatWindowOpenFull}
                title="Buka halaman chat lengkap"
                aria-label="Buka layar penuh"
                onClick={closeAll}
              >
                <ArrowUpRight size={16} />
              </Link>
              <button type="button" onClick={closeAll} aria-label="Tutup chat">
                <X size={17} />
              </button>
            </div>
          </header>

          <div className={styles.chatWindowBody}>
            {activeThread.kind === "direct" ? (
              loadingThread && directMessages.length === 0 ? (
                <span>Memuat pesan...</span>
              ) : directMessages.length === 0 ? (
                <>
                  <Avatar name={activeThread.partner.name} src={activeThread.partner.fotoProfil} size={48} />
                  <strong>{activeThread.partner.name}</strong>
                  <span>Mulai percakapan pribadi</span>
                </>
              ) : (
                <div className={styles.chatDockMessages}>
                  {directMessages.map((msg) => {
                    const { reply, body } = parseDirectReply(msg.content);
                    const hasText = body.trim().length > 0;
                    const mediaOnly = Boolean(msg.imageUrl) && !hasText && !reply;
                    return (
                      <div
                        key={msg.id}
                        className={`${styles.chatDockMsg} ${msg.isMine ? styles.chatDockMsgMine : styles.chatDockMsgOther} ${mediaOnly ? styles.chatDockMsgMediaOnly : ""}`}
                      >
                        {reply && (
                          <div className={styles.chatDockReply}>
                            <strong>{reply.senderName}</strong>
                            <span>{reply.preview}</span>
                          </div>
                        )}
                        {msg.imageUrl &&
                          (isVideoMediaUrl(msg.imageUrl) ? (
                            <video src={msg.imageUrl} controls playsInline preload="metadata" className={styles.chatDockMedia} />
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={msg.imageUrl}
                              alt={isGifMediaUrl(msg.imageUrl) ? "GIF" : "Lampiran chat"}
                              className={styles.chatDockMedia}
                              loading="lazy"
                            />
                          ))}
                        {hasText && <span>{body}</span>}
                      </div>
                    );
                  })}
                  <div ref={endRef} />
                </div>
              )
            ) : loadingThread && groupMessages.length === 0 ? (
              <span>Memuat pesan grup...</span>
            ) : groupMessages.length === 0 ? (
              <>
                <Avatar name={activeThread.group.name} src={activeThread.group.photo} size={48} />
                <strong>{activeThread.group.name}</strong>
                <span>Belum ada pesan di grup ini</span>
              </>
            ) : (
              <div className={styles.chatDockMessages}>
                {groupMessages.map((msg) => {
                  if (msg.isSystem) {
                    return (
                      <div key={msg.id} className={styles.chatDockSystem}>
                        {msg.content}
                      </div>
                    );
                  }
                  const hasText = msg.content.trim().length > 0;
                  const mediaOnly = Boolean(msg.imageUrl) && !hasText;
                  return (
                    <div
                      key={msg.id}
                      className={`${styles.chatDockMsg} ${msg.isMine ? styles.chatDockMsgMine : styles.chatDockMsgOther} ${mediaOnly ? styles.chatDockMsgMediaOnly : ""}`}
                    >
                      {!msg.isMine && <strong className={styles.chatDockSender}>{msg.senderName}</strong>}
                      {msg.imageUrl &&
                        (isVideoMediaUrl(msg.imageUrl) ? (
                          <video src={msg.imageUrl} controls playsInline preload="metadata" className={styles.chatDockMedia} />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={msg.imageUrl}
                            alt={isGifMediaUrl(msg.imageUrl) ? "GIF" : "Lampiran grup"}
                            className={styles.chatDockMedia}
                            loading="lazy"
                          />
                        ))}
                      {hasText && <span>{msg.content}</span>}
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>
            )}
          </div>

          {error && (
            <p className={styles.chatWindowError} role="alert">
              {error}
            </p>
          )}

          {showGifPicker && (
            <div ref={gifPickerRef} className={styles.chatDockGifPicker} role="dialog" aria-label="Pilih GIF">
              <div className={styles.chatDockGifHeader}>
                <Search size={14} aria-hidden="true" />
                <input
                  value={gifQuery}
                  onChange={(event) => setGifQuery(event.target.value)}
                  placeholder="Cari GIF di GIPHY..."
                  aria-label="Cari GIF"
                />
                <button type="button" onClick={() => setShowGifPicker(false)} aria-label="Tutup GIF">
                  <X size={14} />
                </button>
              </div>
              <div className={styles.chatDockGifGrid}>
                {gifLoading ? (
                  <p className={styles.chatDockGifState}>
                    <LoaderCircle size={15} className={styles.spinner} /> Memuat GIF...
                  </p>
                ) : gifError ? (
                  <p className={styles.chatDockGifState}>{gifError}</p>
                ) : gifResults.length === 0 ? (
                  <p className={styles.chatDockGifState}>GIF tidak ditemukan.</p>
                ) : (
                  gifResults.map((gif) => (
                    <button
                      type="button"
                      key={gif.id}
                      className={styles.chatDockGifTile}
                      onClick={() => handleSelectGif(gif)}
                      aria-label={`Kirim GIF ${gif.title}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={gif.previewUrl} alt={gif.title} loading="lazy" />
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {mediaFile && mediaPreviewUrl && (
            <div className={styles.chatDockPreview}>
              {mediaKind === "video" ? (
                <video src={mediaPreviewUrl} className={styles.chatDockPreviewMedia} muted />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaPreviewUrl} alt={mediaFile.name} className={styles.chatDockPreviewMedia} />
              )}
              <span className={styles.chatDockPreviewName}>{mediaFile.name}</span>
              <button type="button" onClick={clearMedia} aria-label="Hapus lampiran" disabled={sending}>
                <X size={14} />
              </button>
            </div>
          )}

          <form className={styles.chatWindowComposer} onSubmit={handleSend}>
            <input
              ref={mediaInputRef}
              type="file"
              accept={[...UPLOAD_RULES.image.mimes, ...UPLOAD_RULES.video.mimes].join(",")}
              hidden
              onChange={handleMediaChange}
            />
            <div className={styles.chatWindowTools}>
              <button
                type="button"
                className={styles.chatToolButton}
                onClick={() => mediaInputRef.current?.click()}
                disabled={sending}
                title="Kirim foto atau video"
                aria-label="Kirim foto atau video"
              >
                <ImagePlus size={16} />
              </button>
              <button
                ref={gifBtnRef}
                type="button"
                className={`${styles.chatToolButton} ${showGifPicker ? styles.chatToolButtonActive : ""}`}
                onClick={() => setShowGifPicker((value) => !value)}
                disabled={sending}
                title="Kirim GIF"
                aria-label="Kirim GIF"
              >
                <span className={styles.chatGifTag}>GIF</span>
              </button>
            </div>
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={activeThread.kind === "direct" ? "Tulis pesan..." : "Kirim pesan ke grup..."}
              aria-label="Tulis pesan"
              disabled={sending}
            />
            <button
              type="submit"
              className={styles.chatSendButton}
              disabled={(!draft.trim() && !mediaFile) || sending}
              aria-label="Kirim pesan"
            >
              {sending ? <LoaderCircle size={17} className={styles.spinner} /> : <Send size={17} />}
            </button>
          </form>
        </section>
      )}

      {open && !activeThread && (
        <section className={styles.chatContacts} aria-label="Daftar chat pribadi dan grup">
          <header className={styles.chatContactsHeader}>
            <strong>Chat &amp; Grup</strong>
            <div className={styles.chatWindowActions}>
              <Link
                href="/chat"
                className={styles.chatWindowOpenFull}
                title="Buka halaman chat"
                aria-label="Buka halaman chat"
                onClick={() => setOpen(false)}
              >
                <ArrowUpRight size={16} />
              </Link>
              <button type="button" onClick={() => setOpen(false)} aria-label="Tutup daftar chat">
                <X size={17} />
              </button>
            </div>
          </header>

          <div className={styles.chatTabs} role="tablist" aria-label="Filter daftar chat">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "all"}
              className={`${styles.chatTabButton} ${tab === "all" ? styles.chatTabButtonActive : ""}`}
              onClick={() => setTab("all")}
            >
              Semua
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "direct"}
              className={`${styles.chatTabButton} ${tab === "direct" ? styles.chatTabButtonActive : ""}`}
              onClick={() => setTab("direct")}
            >
              Personal
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "group"}
              className={`${styles.chatTabButton} ${tab === "group" ? styles.chatTabButtonActive : ""}`}
              onClick={() => setTab("group")}
            >
              Grup
            </button>
          </div>

          <div className={styles.chatContactsList}>
            {loadingList && combinedItems.length === 0 ? (
              <p className={styles.chatEmpty}>Memuat riwayat chat...</p>
            ) : combinedItems.length === 0 && (tab === "group" || suggestedPeople.length === 0) ? (
              <p className={styles.chatEmpty}>
                {tab === "group" ? "Belum bergabung dengan grup mana pun." : "Belum ada percakapan."}
              </p>
            ) : (
              <>
                {combinedItems.map((item) =>
                  item.kind === "direct" ? (
                    <button
                      type="button"
                      className={styles.chatContactRow}
                      key={item.key}
                      onClick={() => {
                        setActiveThread({
                          kind: "direct",
                          partner: {
                            id: item.conversation.partner.id,
                            name: item.conversation.partner.name,
                            fotoProfil: item.conversation.partner.fotoProfil,
                          },
                          conversationId: item.conversation.id,
                        });
                        setOpen(false);
                      }}
                    >
                      <span className={styles.chatAvatarWrap}>
                        <Avatar name={item.conversation.partner.name} src={item.conversation.partner.fotoProfil} size={38} />
                      </span>
                      <span className={styles.chatContactCopy}>
                        <strong>{item.conversation.partner.name}</strong>
                        <small>
                          {item.conversation.lastMessage
                            ? `${item.conversation.lastMessageIsMine ? "Kamu: " : ""}${item.conversation.lastMessage}`
                            : "Personal · Belum ada pesan"}
                        </small>
                      </span>
                      {item.conversation.unread > 0 && (
                        <span className={styles.chatUnreadBadge}>{item.conversation.unread}</span>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.chatContactRow}
                      key={item.key}
                      onClick={() => {
                        setActiveThread({ kind: "group", group: item.group });
                        setOpen(false);
                      }}
                    >
                      <span className={styles.chatAvatarWrap}>
                        <Avatar name={item.group.name} src={item.group.photo} size={38} />
                        <span className={styles.chatGroupBadge} aria-hidden="true">
                          <Users size={10} />
                        </span>
                      </span>
                      <span className={styles.chatContactCopy}>
                        <strong>{item.group.name}</strong>
                        <small>
                          {item.group.lastMessage
                            ? `${item.group.lastMessage.senderName}: ${item.group.lastMessage.content}`
                            : `Grup · ${item.group.memberCount} anggota`}
                        </small>
                      </span>
                    </button>
                  ),
                )}

                {tab !== "group" && suggestedPeople.length > 0 && (
                  <>
                    <div className={styles.chatSectionLabel}>Mulai chat baru</div>
                    {suggestedPeople.map((person) => (
                      <button
                        type="button"
                        className={styles.chatContactRow}
                        key={`person-${person.id}`}
                        onClick={() => {
                          setActiveThread({
                            kind: "direct",
                            partner: { id: person.id, name: person.name, fotoProfil: person.fotoProfil },
                            conversationId: null,
                          });
                          setOpen(false);
                        }}
                      >
                        <span className={styles.chatAvatarWrap}>
                          <Avatar name={person.name} src={person.fotoProfil} size={38} />
                        </span>
                        <span className={styles.chatContactCopy}>
                          <strong>{person.name}</strong>
                          <small>{person.relation === "FRIENDS" ? "Teman" : "Mulai chat baru"}</small>
                        </span>
                      </button>
                    ))}
                  </>
                )}
              </>
            )}
          </div>
        </section>
      )}

      <button
        type="button"
        className={styles.chatDockButton}
        onClick={() => {
          if (activeThread) {
            closeWindowOnly();
            setOpen(true);
          } else {
            setOpen((value) => !value);
          }
        }}
        aria-label="Buka chat"
        aria-expanded={open || Boolean(activeThread)}
      >
        <MessageCircle size={23} fill="currentColor" />
        <span>Chat</span>
        {totalUnread > 0 && <span className={styles.chatDockUnread}>{totalUnread > 99 ? "99+" : totalUnread}</span>}
      </button>
    </>
  );
}
