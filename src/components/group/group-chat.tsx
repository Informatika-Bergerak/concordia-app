"use client";

import { useState, useRef, useEffect, useMemo, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowLeft, Send, MessageCircle, MoreVertical, X, Check, ImagePlus, Image as ImageIcon, Video, Search, LoaderCircle, Calendar, Users, MapPin } from "lucide-react";
import { uploadFile } from "@/lib/uploads/client";
import { UPLOAD_RULES } from "@/lib/uploads/config";
import type { GiphyGifResult } from "@/app/api/giphy/route";
import { sendGroupMessageAction, editGroupMessageAction, deleteGroupMessageAction } from "@/modules/group/actions";
import { toggleEventParticipationAction } from "@/modules/event/actions";
import { getEventTimeStatus } from "@/modules/event/constants";
import { useEventWebSocket } from "@/lib/realtime/use-event-ws";
import type { GroupDetail, GroupChatMessage } from "@/modules/group/types";
import { MessageContextMenu } from "./message-context-menu";
import { GroupInformation } from "./group-information";
import type { GroupJoinRequestListItem, GroupMemberListItem, GroupEventSummary } from "@/modules/group/types";
import styles from "./group.module.css";

type GroupChatProps = {
  group: GroupDetail;
  messages: GroupChatMessage[];
  currentUserId: number;
  members: GroupMemberListItem[];
  joinRequests: GroupJoinRequestListItem[];
  groupEvents: GroupEventSummary[];
  canManage: boolean;
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}

function formatTime(date: Date): string {
  const d = new Date(date);
  return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

function formatDateSeparator(date: Date): string {
  const d = new Date(date);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Hari ini";
  if (diffDays === 1) return "Kemarin";
  return d.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

const GIF_CATEGORIES = [
  { label: "Trending", query: "" },
  { label: "Haha", query: "haha" },
  { label: "Love", query: "love" },
  { label: "Kaget", query: "shocked" },
  { label: "Sedih", query: "sad" },
  { label: "Setuju", query: "agree" },
  { label: "Mantap", query: "awesome" },
] as const;

function isVideoUrl(url: string): boolean {
  return /\/video\/upload\//i.test(url) || /\.(mp4|webm|mov)(\?|$)/i.test(url);
}

function isGifUrl(url: string | null): boolean {
  return Boolean(url && (/giphy\.com/i.test(url) || /\.gif(\?|$)/i.test(url)));
}

const EDIT_WINDOW_MS = 30 * 60 * 1000;

function canEditMessage(createdAt: Date): boolean {
  return Date.now() - new Date(createdAt).getTime() <= EDIT_WINDOW_MS;
}

type ReplyMeta = {
  id: number;
  senderName: string;
  preview: string;
};

const REPLY_PREFIX_REGEX = /^\[\[reply:(\d+):([^:\]]*):([^\]]*)\]\]\n?([\s\S]*)$/;

function parseMessageReply(rawContent: string): { reply: ReplyMeta | null; body: string } {
  const match = rawContent.match(REPLY_PREFIX_REGEX);
  if (!match) return { reply: null, body: rawContent };
  try {
    return {
      reply: {
        id: Number(match[1]),
        senderName: decodeURIComponent(match[2]),
        preview: decodeURIComponent(match[3]),
      },
      body: match[4] ?? "",
    };
  } catch {
    return { reply: null, body: rawContent };
  }
}

function buildReplyPreview(msg: GroupChatMessage): string {
  const { body } = parseMessageReply(msg.content);
  const trimmed = body.trim().replace(/\s+/g, " ");
  if (trimmed) return trimmed.length > 80 ? `${trimmed.slice(0, 80)}…` : trimmed;
  if (msg.imageUrl) {
    if (isVideoUrl(msg.imageUrl)) return "🎬 Video";
    if (/giphy\.com/i.test(msg.imageUrl)) return "🎞️ GIF";
    return "📷 Foto";
  }
  return "Pesan";
}

function formatMessageWithReply(body: string, reply: ReplyMeta | null): string {
  if (!reply) return body;
  const header = `[[reply:${reply.id}:${encodeURIComponent(reply.senderName)}:${encodeURIComponent(reply.preview)}]]`;
  return body ? `${header}\n${body}` : header;
}

function isSameDay(a: Date, b: Date): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderTextWithMentions(text: string, members: GroupMemberListItem[]) {
  const byAlias = new Map<string, GroupMemberListItem>();
  for (const member of members) {
    if (member.name.trim()) byAlias.set(member.name.trim().toLowerCase(), member);
    if (member.username.trim()) byAlias.set(member.username.trim().toLowerCase(), member);
  }
  const aliases = [...byAlias.keys()].sort((a, b) => b.length - a.length);
  if (aliases.length === 0) return <span>{text}</span>;

  const pattern = new RegExp(`@(?:${aliases.map(escapeRegExp).join("|")})(?=$|[^\\p{L}\\p{N}_-])`, "giu");
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const target = byAlias.get(match[0].slice(1).toLowerCase());
    if (target) {
      nodes.push(
        <Link key={`m-${match.index}`} href={`/profil/${target.userId}`} className={styles.mentionLink}>
          {match[0]}
        </Link>,
      );
    } else {
      nodes.push(match[0]);
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return <span>{nodes}</span>;
}

export function GroupChat({ group, messages: initialMessages, currentUserId, members, joinRequests, groupEvents, canManage }: GroupChatProps) {
  const [messages, setMessages] = useState(initialMessages);
  const [text, setText] = useState("");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaKind, setMediaKind] = useState<"image" | "video" | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [showMediaMenu, setShowMediaMenu] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [gifQuery, setGifQuery] = useState("");
  const [gifResults, setGifResults] = useState<GiphyGifResult[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifError, setGifError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ReplyMeta | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<number | null>(null);
  const [editingTarget, setEditingTarget] = useState<{ id: number; originalBody: string; reply: ReplyMeta | null } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [showMembers, setShowMembers] = useState(false);
  const [joiningEventId, setJoiningEventId] = useState<number | null>(null);
  const [mentionState, setMentionState] = useState<{ start: number; end: number; query: string } | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [isPending, startTransition] = useTransition();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const mediaMenuWrapRef = useRef<HTMLDivElement>(null);
  const gifPickerRef = useRef<HTMLDivElement>(null);
  const gifTriggerRef = useRef<HTMLButtonElement>(null);
  const gifSearchInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  // Scroll ke bawah saat ada pesan baru
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const events = new EventSource(`/api/groups/${group.id}/events`);
    events.onmessage = (event) => {
      const data = JSON.parse(event.data) as { type?: string };
      if (data.type !== "connected" && data.type !== "keepalive") router.refresh();
    };
    return () => events.close();
  }, [group.id, router]);

  useEventWebSocket(() => {
    router.refresh();
  });

  // Scroll ke bawah saat mount
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView();
  }, []);

  // Update messages if initialMessages changes (after revalidation)
  useEffect(() => {
    setMessages(initialMessages);
  }, [initialMessages]);

  useEffect(() => {
    return () => {
      if (mediaPreview) URL.revokeObjectURL(mediaPreview);
    };
  }, [mediaPreview]);

  useEffect(() => {
    if (!showMediaMenu && !showGifPicker) return;

    function handleOutsidePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (showMediaMenu && !mediaMenuWrapRef.current?.contains(target)) {
        setShowMediaMenu(false);
      }
      if (
        showGifPicker &&
        !gifPickerRef.current?.contains(target) &&
        !gifTriggerRef.current?.contains(target)
      ) {
        setShowGifPicker(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setShowMediaMenu(false);
        setShowGifPicker(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [showMediaMenu, showGifPicker]);

  useEffect(() => {
    if (!showGifPicker) return;

    window.setTimeout(() => gifSearchInputRef.current?.focus(), 0);
    const controller = new AbortController();
    const query = gifQuery.trim();
    const timer = window.setTimeout(async () => {
      setGifLoading(true);
      setGifError(null);
      try {
        const url = query ? `/api/giphy?q=${encodeURIComponent(query)}` : "/api/giphy";
        const response = await fetch(url, { signal: controller.signal });
        const data = (await response.json().catch(() => null)) as { gifs?: GiphyGifResult[]; error?: string } | null;
        if (!response.ok) {
          setGifResults([]);
          setGifError(data?.error ?? "Gagal memuat GIF dari Giphy.");
          return;
        }
        setGifResults(data?.gifs ?? []);
      } catch (fetchError) {
        if (controller.signal.aborted) return;
        setGifResults([]);
        setGifError(fetchError instanceof Error ? fetchError.message : "Gagal memuat GIF dari Giphy.");
      } finally {
        if (!controller.signal.aborted) {
          setGifLoading(false);
        }
      }
    }, query ? 250 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [gifQuery, showGifPicker]);

  const clearMedia = () => {
    setMediaFile(null);
    setMediaKind(null);
    setMediaPreview(null);
    if (imageInputRef.current) imageInputRef.current.value = "";
    if (videoInputRef.current) videoInputRef.current.value = "";
  };

  const handleMediaChange = (e: React.ChangeEvent<HTMLInputElement>, kind: "image" | "video") => {
    const file = e.target.files?.[0];
    if (!file) return;
    const rule = UPLOAD_RULES[kind];
    if (!rule.mimes.includes(file.type)) {
      setMediaError(`Format ${kind === "image" ? "foto" : "video"} harus ${rule.label}.`);
      e.target.value = "";
      return;
    }
    if (file.size > rule.maxBytes) {
      setMediaError(`Ukuran ${kind === "image" ? "foto" : "video"} maksimal ${Math.round(rule.maxBytes / 1024 / 1024)} MB.`);
      e.target.value = "";
      return;
    }
    setMediaError(null);
    setMediaFile(file);
    setMediaKind(kind);
    setMediaPreview(URL.createObjectURL(file));
    setShowMediaMenu(false);
  };

  const handleSelectGif = async (gif: GiphyGifResult) => {
    if (isSubmitting) return;
    setShowGifPicker(false);
    setMediaError(null);
    setIsSubmitting(true);

    const caption = text.trim();
    const payloadContent = formatMessageWithReply(caption, replyTo);
    try {
      const result = await sendGroupMessageAction({
        groupId: group.id,
        content: payloadContent,
        imageUrl: gif.url,
      });
      if (!result.ok) {
        setMediaError(result.error);
        return;
      }
      setText("");
      setReplyTo(null);
      setMentionState(null);
      router.refresh();
      inputRef.current?.focus();
    } catch (submitError) {
      setMediaError(submitError instanceof Error ? submitError.message : "Gagal mengirim GIF, coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const mentionSuggestions = useMemo(() => {
    if (!mentionState) return [];
    const q = mentionState.query.trim().toLowerCase();
    return members
      .filter(
        (member) =>
          member.userId !== currentUserId &&
          (!q ||
            member.name.toLowerCase().includes(q) ||
            member.username.toLowerCase().includes(q)),
      )
      .slice(0, 6);
  }, [mentionState, members, currentUserId]);

  const updateMentionFromInput = (value: string, cursorPos: number | null) => {
    const pos = cursorPos ?? value.length;
    const beforeCursor = value.slice(0, pos);
    const match = beforeCursor.match(/(?:^|\s)@([^\s@]{0,40})$/);
    if (!match) {
      setMentionState(null);
      return;
    }
    const query = match[1] ?? "";
    const start = pos - query.length - 1;
    setMentionState({ start, end: pos, query });
    setMentionIndex(0);
  };

  const selectMention = (member: GroupMemberListItem) => {
    if (!mentionState) return;
    const token = `@${member.name} `;
    const nextText = `${text.slice(0, mentionState.start)}${token}${text.slice(mentionState.end)}`;
    const nextCursor = mentionState.start + token.length;
    setText(nextText);
    setMentionState(null);
    setMentionIndex(0);
    window.setTimeout(() => {
      const input = inputRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(nextCursor, nextCursor);
    }, 0);
  };

  const scrollToMessage = (messageId: number) => {
    const el = document.getElementById(`group-msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMsgId(messageId);
    window.setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === messageId ? null : prev));
    }, 1500);
  };

  const cancelEditing = () => {
    setEditingTarget(null);
    setText("");
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const content = text.trim();

    if (editingTarget) {
      if (!content) return;
      setIsSubmitting(true);
      setMediaError(null);
      try {
        const nextContent = formatMessageWithReply(content, editingTarget.reply);
        const result = await editGroupMessageAction({
          groupId: group.id,
          messageId: editingTarget.id,
          content: nextContent,
        });
        if (!result.ok) {
          setMediaError(result.error);
          return;
        }
        setEditingTarget(null);
        setText("");
        router.refresh();
        inputRef.current?.focus();
      } catch (submitError) {
        setMediaError(submitError instanceof Error ? submitError.message : "Gagal mengedit pesan, coba lagi.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!content && !mediaFile) return;

    setIsSubmitting(true);
    setMediaError(null);
    try {
      let mediaUrl: string | undefined;
      if (mediaFile) {
        mediaUrl = (await uploadFile(mediaFile, "groupChat")).url;
      }

      const payloadContent = formatMessageWithReply(content, replyTo);
      const result = await sendGroupMessageAction({ groupId: group.id, content: payloadContent, imageUrl: mediaUrl });
      if (!result.ok) {
        setMediaError(result.error);
        return;
      }

      setText("");
      clearMedia();
      setReplyTo(null);
      router.refresh();
      inputRef.current?.focus();
    } catch (submitError) {
      setMediaError(submitError instanceof Error ? submitError.message : "Gagal mengirim pesan, coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJoinSharedEvent = async (eventId: number) => {
    if (joiningEventId === eventId) return;
    setJoiningEventId(eventId);
    try {
      const result = await toggleEventParticipationAction({ eventId });
      if (result.ok) {
        setMessages((prev) =>
          prev.map((m) =>
            m.sharedEvent?.id === eventId
              ? {
                  ...m,
                  sharedEvent: {
                    ...m.sharedEvent,
                    isJoined: result.joined,
                    participantCount: result.joined
                      ? m.sharedEvent.participantCount + 1
                      : Math.max(0, m.sharedEvent.participantCount - 1),
                  },
                }
              : m,
          ),
        );
        router.refresh();
      } else {
        setMediaError(result.error);
        router.refresh();
      }
    } finally {
      setJoiningEventId(null);
    }
  };

  const formatEventShareDate = (startDate: string, startTime: string): string => {
    const date = new Date(`${startDate}T${startTime}:00`);
    if (Number.isNaN(date.getTime())) return `${startDate} · ${startTime}`;
    const dateLabel = date.toLocaleDateString("id-ID", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    return `${dateLabel} · ${startTime} WIB`;
  };

  const renderMessageContent = (content: string, sharedEvent: GroupChatMessage["sharedEvent"]) => {
    const match = content.startsWith("📅 Event: ")
      ? content.match(/\/event\?event=(\d+)/)
      : null;
    if (!match) {
      return renderTextWithMentions(content, members);
    }

    const eventId = Number(match[1]);
    if (sharedEvent) {
      const timeStatus = getEventTimeStatus(sharedEvent);
      const isCancelled = timeStatus.key === "cancelled";
      const isCompleted = timeStatus.key === "completed";
      const hostName = sharedEvent.groupName || sharedEvent.creatorName;
      const hostPhoto = sharedEvent.groupPhoto || sharedEvent.creatorPhoto;

      return (
        <div className={styles.eventShareCard}>
          {sharedEvent.coverImage && (
            <Link href={`/event?event=${eventId}`} className={styles.eventCardCover}>
              <Image
                src={sharedEvent.coverImage}
                alt={sharedEvent.title}
                width={420}
                height={180}
                unoptimized
              />
            </Link>
          )}
          <div className={styles.eventCardBody}>
            <div className={styles.eventCardMetaRow}>
              <div className={styles.eventCardDate}>
                <Calendar size={14} className={styles.eventCardCalIcon} />
                <span>{formatEventShareDate(sharedEvent.startDate, sharedEvent.startTime)}</span>
              </div>
              <div className={styles.eventCardRightMeta}>
                <div className={styles.eventCardCreatorAvatar} title={sharedEvent.creatorName}>
                  {sharedEvent.creatorPhoto ? (
                    <Image src={sharedEvent.creatorPhoto} alt={sharedEvent.creatorName} width={20} height={20} unoptimized />
                  ) : (
                    <span>{getInitials(sharedEvent.creatorName)}</span>
                  )}
                </div>
                <span className={styles.eventCardCountPill}>
                  <Users size={11} />
                  <span>{sharedEvent.participantCount}</span>
                </span>
              </div>
            </div>

            <Link href={`/event?event=${eventId}`} className={styles.eventCardTitle}>
              {sharedEvent.title}
            </Link>

            {sharedEvent.description && (
              <p className={styles.eventCardDesc}>{sharedEvent.description}</p>
            )}

            <div className={styles.eventCardFooter}>
              <div className={styles.eventCardHost}>
                <div className={styles.eventCardHostAvatar}>
                  {hostPhoto ? (
                    <Image src={hostPhoto} alt={hostName} width={34} height={34} unoptimized />
                  ) : (
                    <span>{getInitials(hostName)}</span>
                  )}
                </div>
                <div className={styles.eventCardHostText}>
                  <span className={styles.eventCardHostName}>{hostName}</span>
                  <span className={styles.eventCardLocation}>
                    {sharedEvent.isOnline ? <Video size={12} /> : <MapPin size={12} />}
                    <span>{sharedEvent.location}</span>
                  </span>
                </div>
              </div>

              {isCancelled ? (
                <button type="button" className={styles.eventCardBtnDisabled} disabled>
                  Dibatalkan
                </button>
              ) : isCompleted ? (
                <button type="button" className={styles.eventCardBtnDisabled} disabled>
                  Event Selesai
                </button>
              ) : sharedEvent.creatorId !== currentUserId ? (
                <button
                  type="button"
                  className={`${styles.eventCardBtn} ${sharedEvent.isJoined ? styles.eventCardBtnJoined : ""}`}
                  disabled={joiningEventId === eventId}
                  onClick={() => handleJoinSharedEvent(eventId)}
                >
                  {joiningEventId === eventId ? "Memproses..." : sharedEvent.isJoined ? "Batal" : "Join"}
                </button>
              ) : (
                <Link href={`/event?event=${eventId}`} className={styles.eventCardBtnSecondary}>
                  Detail
                </Link>
              )}
            </div>
          </div>
        </div>
      );
    }

    const lines = content.split("\n");
    const titleText = lines[0].replace(/^📅 Event:\s*/, "");
    const detailLines = lines.slice(1).filter((line) => !line.startsWith("🔗 "));

    return (
      <div className={styles.eventShareWrap}>
        <span>
          📅 Event:{" "}
          <Link href={`/event?event=${eventId}`} className={styles.eventShareLink}>
            {titleText}
          </Link>
        </span>
        {detailLines.length > 0 && <span>{detailLines.join("\n")}</span>}
      </div>
    );
  };

  return (
    <div className={styles.chatPage}>
      {/* Header */}
      <div className={styles.chatHeader}>
        <Link href="/grup" className={styles.backBtn} aria-label="Kembali ke daftar grup">
          <ArrowLeft size={20} />
        </Link>
        <div className={styles.chatAvatar}>
          {group.photo ? (
            <Image src={group.photo} alt={group.name} width={46} height={46} unoptimized />
          ) : (
            getInitials(group.name)
          )}
        </div>
        <div className={styles.chatHeaderInfo}>
          <div className={styles.chatHeaderName}>{group.name}</div>
        </div>
        <button
          type="button"
          className={styles.chatHeaderMenuBtn}
          onClick={() => setShowMembers(true)}
          aria-label="Info grup"
          title="Info grup"
        >
          <MoreVertical size={20} />
        </button>
      </div>

      {showMembers && <GroupInformation group={group} members={members} joinRequests={joinRequests} groupEvents={groupEvents} currentUserId={currentUserId} canManage={canManage} onClose={() => setShowMembers(false)} onUpdated={() => router.refresh()} />}

      {/* Messages */}
      <div className={styles.messages}>
        {messages.length === 0 ? (
          <div className={styles.messagesEmpty}>
            <MessageCircle size={40} />
            <p>Belum ada pesan di grup ini.</p>
            <p>Mulai percakapan sekarang!</p>
          </div>
        ) : (
          messages.map((msg, i) => {
            const isSystem = msg.isSystem;
            const isOwn = !isSystem && msg.senderId === currentUserId;
            const showDate =
              i === 0 || !isSameDay(messages[i - 1].createdAt, msg.createdAt);
            // Show sender name only for other's messages, and only when sender changes
            const showSender =
              !isSystem &&
              !isOwn &&
              (i === 0 ||
                messages[i - 1].isSystem ||
                messages[i - 1].senderId !== msg.senderId ||
                !isSameDay(messages[i - 1].createdAt, msg.createdAt));

            const parsedContent = parseMessageReply(msg.content);

            return (
              <div key={msg.id} id={`group-msg-${msg.id}`}>
                {showDate && (
                  <div
                    style={{
                      textAlign: "center",
                      fontSize: 11,
                      color: "var(--ink-muted)",
                      padding: "8px 0",
                      fontWeight: 700,
                    }}
                  >
                    {formatDateSeparator(msg.createdAt)}
                  </div>
                )}
                {isSystem ? (
                  <div className={styles.systemMessage}>{msg.content}</div>
                ) : (
                <div className={`${styles.msgRow} ${isOwn ? styles.msgRowOwn : styles.msgRowOther} ${highlightedMsgId === msg.id ? styles.msgRowHighlighted : ""}`}>
                <div className={`${styles.msgBubble} ${isOwn ? styles.msgOwn : styles.msgOther} ${
                  msg.imageUrl && !parsedContent.body && !parsedContent.reply ? styles.msgMediaOnly : ""
                }`}>
                  {showSender && (
                    <span className={styles.msgSender}>{msg.senderName}</span>
                  )}
                  {parsedContent.reply && (
                    <button
                      type="button"
                      className={styles.replyQuote}
                      onClick={() => scrollToMessage(parsedContent.reply!.id)}
                    >
                      <strong>{parsedContent.reply.senderName}</strong>
                      <span>{parsedContent.reply.preview}</span>
                    </button>
                  )}
                  {msg.imageUrl &&
                    (isVideoUrl(msg.imageUrl) ? (
                      <video className={styles.messageVideo} controls playsInline preload="metadata">
                        <source src={msg.imageUrl} />
                        Browser Anda tidak mendukung pemutar video.
                      </video>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={msg.imageUrl} alt="Media pesan" className={styles.messageImage} loading="lazy" />
                    ))}
                  {parsedContent.body && renderMessageContent(parsedContent.body, msg.sharedEvent)}
                  {msg.updatedAt && new Date(msg.updatedAt).getTime() !== new Date(msg.createdAt).getTime() ? <small className={styles.editedLabel}> (diedit)</small> : null}
                  <span className={styles.msgTime}>{formatTime(msg.createdAt)}</span>
                </div>
                <div className={styles.msgActionRail}>
                  <button type="button" className={styles.msgActionsBtn} aria-label="Menu pesan" onClick={() => setMenuOpenId(menuOpenId === msg.id ? null : msg.id)}><MoreVertical size={16} /></button>
                  {menuOpenId === msg.id && (
                    <MessageContextMenu
                      onReply={() => {
                        setEditingTarget(null);
                        setReplyTo({
                          id: msg.id,
                          senderName: msg.senderName,
                          preview: buildReplyPreview(msg),
                        });
                        setMenuOpenId(null);
                        inputRef.current?.focus();
                      }}
                      onEdit={isOwn && !isGifUrl(msg.imageUrl) && canEditMessage(msg.createdAt) && parsedContent.body.trim() ? () => {
                        setReplyTo(null);
                        clearMedia();
                        setShowMediaMenu(false);
                        setShowGifPicker(false);
                        setMediaError(null);
                        setEditingTarget({ id: msg.id, originalBody: parsedContent.body, reply: parsedContent.reply });
                        setText(parsedContent.body);
                        setMenuOpenId(null);
                        window.setTimeout(() => inputRef.current?.focus(), 0);
                      } : undefined}
                      onDelete={(isOwn || canManage) ? () => { setDeleteTarget(msg.id); setMenuOpenId(null); } : undefined}
                      onClose={() => setMenuOpenId(null)}
                    />
                  )}
                </div>
                </div>
                )}
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {deleteTarget !== null && <div className={styles.confirmOverlay} role="dialog" aria-modal="true"><div className={styles.confirmModal}><h2>Hapus Pesan?</h2><p>Apakah Anda yakin ingin menghapus pesan ini? Pesan yang dihapus tidak akan ditampilkan lagi dalam percakapan.</p><div className={styles.confirmActions}><button type="button" className={styles.cancelBtn} onClick={() => setDeleteTarget(null)}>Batal</button><button type="button" className={styles.dangerBtn} disabled={isPending} onClick={() => { const id = deleteTarget; startTransition(async () => { const result = await deleteGroupMessageAction({ groupId: group.id, messageId: id }); if (result.ok) setMessages((prev) => prev.filter((item) => item.id !== id)); setDeleteTarget(null); }); }}>Hapus Pesan</button></div></div></div>}

      {/* Input */}
      {mediaError && (
        <div className={styles.mediaError} role="alert">
          <span>{mediaError}</span>
          <button type="button" onClick={() => setMediaError(null)} aria-label="Tutup pesan error">
            <X size={14} />
          </button>
        </div>
      )}
      {mediaPreview && (
        <div className={styles.imagePreview}>
          {mediaKind === "video" ? (
            <video src={mediaPreview} className={styles.videoPreview} controls playsInline preload="metadata" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaPreview} alt="Preview foto" />
          )}
          <button type="button" onClick={clearMedia} disabled={isSubmitting} aria-label="Hapus media">
            ×
          </button>
        </div>
      )}
      {editingTarget && (
        <div className={styles.replyComposerBar}>
          <div className={styles.replyComposerBody}>
            <strong>Edit pesan</strong>
            <span>{editingTarget.originalBody}</span>
          </div>
          <button
            type="button"
            className={styles.replyComposerClose}
            onClick={cancelEditing}
            aria-label="Batal edit pesan"
          >
            <X size={16} />
          </button>
        </div>
      )}
      {replyTo && (
        <div className={styles.replyComposerBar}>
          <div className={styles.replyComposerBody}>
            <strong>Membalas {replyTo.senderName}</strong>
            <span>{replyTo.preview}</span>
          </div>
          <button
            type="button"
            className={styles.replyComposerClose}
            onClick={() => setReplyTo(null)}
            aria-label="Batal membalas"
          >
            <X size={16} />
          </button>
        </div>
      )}
      {showGifPicker && (
        <div ref={gifPickerRef} className={styles.giphyPicker} role="dialog" aria-label="Pilih GIF dari Giphy">
          <div className={styles.giphyHeader}>
            <div className={styles.giphySearchRow}>
              <Search size={15} className={styles.giphySearchIcon} aria-hidden="true" />
              <input
                ref={gifSearchInputRef}
                type="text"
                className={styles.giphySearchInput}
                value={gifQuery}
                onChange={(event) => setGifQuery(event.target.value)}
                placeholder="Cari GIF di GIPHY..."
                aria-label="Cari GIF di GIPHY"
                maxLength={80}
              />
              {gifQuery && (
                <button
                  type="button"
                  className={styles.giphyClearButton}
                  onClick={() => {
                    setGifQuery("");
                    gifSearchInputRef.current?.focus();
                  }}
                  aria-label="Bersihkan pencarian GIF"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
            </div>
            <button
              type="button"
              className={styles.giphyCloseButton}
              onClick={() => setShowGifPicker(false)}
              aria-label="Tutup pemilih GIF"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <div className={styles.giphyCategories} role="tablist" aria-label="Kategori GIF">
            {GIF_CATEGORIES.map((category) => {
              const isActive = gifQuery.trim().toLowerCase() === category.query;
              return (
                <button
                  type="button"
                  key={category.label}
                  role="tab"
                  aria-selected={isActive}
                  className={`${styles.giphyCategoryChip} ${isActive ? styles.giphyCategoryChipActive : ""}`}
                  onClick={() => setGifQuery(category.query)}
                >
                  {category.label}
                </button>
              );
            })}
          </div>
          <div className={styles.giphyGridBody}>
            {gifLoading ? (
              <div className={styles.giphyState}>
                <LoaderCircle className={styles.spinner} size={20} aria-hidden="true" />
                <span>Memuat GIF...</span>
              </div>
            ) : gifError ? (
              <p className={styles.giphyError}>{gifError}</p>
            ) : gifResults.length === 0 ? (
              <p className={styles.giphyEmpty}>GIF tidak ditemukan.</p>
            ) : (
              <div className={styles.giphyGrid}>
                {gifResults.map((gif) => (
                  <button
                    type="button"
                    key={gif.id}
                    className={styles.giphyTile}
                    onClick={() => handleSelectGif(gif)}
                    aria-label={`Pilih GIF ${gif.title}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={gif.previewUrl} alt={gif.title} loading="lazy" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className={styles.giphyFooter}>
            <span>{gifQuery.trim() ? `Hasil untuk "${gifQuery.trim()}"` : "Sedang tren"}</span>
            <span>Powered by GIPHY</span>
          </div>
        </div>
      )}
      {mentionSuggestions.length > 0 && (
        <div className={styles.mentionDropdown} role="listbox" aria-label="Pilih anggota untuk di-mention">
          {mentionSuggestions.map((member, index) => (
            <button
              key={member.userId}
              type="button"
              role="option"
              aria-selected={index === mentionIndex}
              className={`${styles.mentionItem} ${index === mentionIndex ? styles.mentionItemActive : ""}`}
              onMouseDown={(e) => {
                e.preventDefault();
                selectMention(member);
              }}
            >
              <span className={styles.mentionAvatar}>
                {member.photo ? (
                  <Image src={member.photo} alt={member.name} width={28} height={28} unoptimized />
                ) : (
                  getInitials(member.name)
                )}
              </span>
              <span className={styles.mentionText}>
                <strong>{member.name}</strong>
                {member.username && <small>@{member.username}</small>}
              </span>
            </button>
          ))}
        </div>
      )}
      <form className={styles.chatInput} onSubmit={(e) => { setMentionState(null); void handleSend(e); }}>
        <input
          ref={inputRef}
          type="text"
          placeholder={editingTarget ? "Edit pesan..." : "Ketik pesan... (gunakan @ untuk mention)"}
          value={text}
          onChange={(e) => {
            const val = e.target.value;
            setText(val);
            updateMentionFromInput(val, e.target.selectionStart);
          }}
          onClick={(e) => updateMentionFromInput(e.currentTarget.value, e.currentTarget.selectionStart)}
          onKeyUp={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === "Escape") return;
            updateMentionFromInput(e.currentTarget.value, e.currentTarget.selectionStart);
          }}
          onKeyDown={(e) => {
            if (mentionSuggestions.length === 0) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setMentionIndex((prev) => (prev + 1) % mentionSuggestions.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setMentionIndex((prev) => (prev - 1 + mentionSuggestions.length) % mentionSuggestions.length);
            } else if (e.key === "Enter" || e.key === "Tab") {
              e.preventDefault();
              selectMention(mentionSuggestions[mentionIndex] ?? mentionSuggestions[0]);
            } else if (e.key === "Escape") {
              e.preventDefault();
              setMentionState(null);
            }
          }}
          maxLength={2000}
          autoComplete="off"
          aria-label={editingTarget ? "Edit pesan" : "Tulis pesan"}
          disabled={isSubmitting}
        />
        <input ref={imageInputRef} type="file" accept={UPLOAD_RULES.image.mimes.join(",")} hidden onChange={(e) => handleMediaChange(e, "image")} />
        <input ref={videoInputRef} type="file" accept={UPLOAD_RULES.video.mimes.join(",")} hidden onChange={(e) => handleMediaChange(e, "video")} />
        <div ref={mediaMenuWrapRef} className={styles.mediaBtnWrap}>
          <button
            type="button"
            className={`${styles.imageBtn} ${showMediaMenu || mediaFile ? styles.toolBtnActive : ""}`}
            onClick={() => {
              setShowGifPicker(false);
              setShowMediaMenu((prev) => !prev);
            }}
            disabled={isSubmitting || Boolean(editingTarget)}
            aria-label="Kirim media"
            aria-expanded={showMediaMenu}
            aria-haspopup="menu"
          >
            <ImagePlus size={18} />
          </button>
          {showMediaMenu && (
            <div className={styles.mediaMenu} role="menu" aria-label="Pilih jenis media">
              <button
                type="button"
                role="menuitem"
                className={styles.mediaMenuItem}
                onClick={() => {
                  setShowMediaMenu(false);
                  imageInputRef.current?.click();
                }}
              >
                <ImageIcon size={16} aria-hidden="true" />
                <span>Foto</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.mediaMenuItem}
                onClick={() => {
                  setShowMediaMenu(false);
                  videoInputRef.current?.click();
                }}
              >
                <Video size={16} aria-hidden="true" />
                <span>Video</span>
              </button>
            </div>
          )}
        </div>
        <button
          ref={gifTriggerRef}
          type="button"
          className={`${styles.gifBtn} ${showGifPicker ? styles.toolBtnActive : ""}`}
          onClick={() => {
            setShowMediaMenu(false);
            setShowGifPicker((prev) => !prev);
          }}
          disabled={isSubmitting || Boolean(editingTarget)}
          aria-label="Pilih GIF dari Giphy"
          aria-expanded={showGifPicker}
        >
          <span className={styles.gifBadge} aria-hidden="true">GIF</span>
        </button>
        <button type="submit" className={styles.sendBtn} disabled={(editingTarget ? !text.trim() : (!text.trim() && !mediaFile)) || isSubmitting} aria-label={editingTarget ? "Simpan editan" : "Kirim pesan"}>
          {isSubmitting ? <LoaderCircle className={styles.spinner} size={18} aria-hidden="true" /> : editingTarget ? <Check size={18} /> : <Send size={18} />}
        </button>
      </form>
    </div>
  );
}
