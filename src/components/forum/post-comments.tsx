"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { ChevronDown, ChevronUp, Heart, LoaderCircle, Search, Send, Smile, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { RoleBadge } from "@/components/ui/role-badge";
import { TrustLevelBadge } from "@/components/ui/trust-level-badge";
import type { GiphyGifResult } from "@/app/api/giphy/route";
import { selectTopLikedComments } from "@/lib/forum/feed-state";
import type { FeedComment, FeedMention } from "@/modules/forum/types";
import {
  createCommentAction,
  deleteCommentAction,
  editCommentAction,
  toggleCommentLikeAction,
} from "@/modules/forum/actions";
import type { Role } from "@/generated/prisma/enums";
import styles from "./post-card.module.css";

type MentionCandidate = { id: number; name: string; username: string; photo: string | null };

const COMMENT_EMOJIS = ["😀", "😂", "😍", "🥳", "😢", "😮", "😡", "🙏", "👍", "🔥", "🎉", "❤️"] as const;

const GIF_CATEGORIES = [
  { label: "Trending", query: "" },
  { label: "Haha", query: "haha" },
  { label: "Love", query: "love" },
  { label: "Kaget", query: "shocked" },
  { label: "Sedih", query: "sad" },
  { label: "Setuju", query: "agree" },
  { label: "Mantap", query: "awesome" },
] as const;

function renderText(text: string, mentions: FeedMention[]) {
  if (!mentions.length) return text;
  const mentionsByName = new Map(mentions.map((mention) => [mention.name, mention]));
  return text.split(/(\s+)/).map((part, index) => {
    const mention = mentionsByName.get(part.replace(/^@/, ""));
    return mention ? (
      <Link className={styles.mention} href={`/profil/${mention.userId}`} key={`${part}-${index}`}>
        {part}
      </Link>
    ) : part;
  });
}

function updateComment(items: FeedComment[], commentId: string, update: (comment: FeedComment) => FeedComment): FeedComment[] {
  return items.map((item) => item.id === commentId
    ? update(item)
    : { ...item, replies: updateComment(item.replies, commentId, update) });
}

function hasComment(items: FeedComment[], commentId: string): boolean {
  for (const item of items) {
    if (item.id === commentId || hasComment(item.replies, commentId)) return true;
  }
  return false;
}

function appendComment(items: FeedComment[], comment: FeedComment): FeedComment[] {
  if (hasComment(items, comment.id)) return items;
  if (!comment.parentId) return [...items, comment];
  return items.map((item) =>
    item.id === comment.parentId
      ? { ...item, replies: [...item.replies, comment] }
      : { ...item, replies: appendComment(item.replies, comment) },
  );
}

type FlatReply = {
  comment: FeedComment;
  replyToName?: string;
};

function flattenReplies(
  replies: FeedComment[],
  rootId: string,
  parentName?: string,
): FlatReply[] {
  const result: FlatReply[] = [];
  for (const reply of replies) {
    result.push({
      comment: reply,
      replyToName: reply.parentId && reply.parentId !== rootId ? parentName : undefined,
    });
    if (reply.replies.length > 0) {
      result.push(...flattenReplies(reply.replies, rootId, reply.authorName));
    }
  }
  return result;
}

function findRootCommentId(items: FeedComment[], targetId: string): string | null {
  for (const root of items) {
    if (root.id === targetId || hasComment(root.replies, targetId)) {
      return root.id;
    }
  }
  return null;
}

export function PostComments({
  postId,
  initialComments,
  initialCount,
  viewerId,
  viewerRole,
  previewLimit,
  fixedComposer = false,
}: {
  postId: number;
  initialComments: FeedComment[];
  initialCount: number;
  viewerId?: number;
  viewerRole?: Role;
  previewLimit?: number;
  fixedComposer?: boolean;
}) {
  const [comments, setComments] = useState(initialComments);
  const [collapsed, setCollapsed] = useState(false);
  const [count, setCount] = useState(initialCount);
  const [text, setText] = useState("");
  const [activeParent, setActiveParent] = useState<FeedComment | null>(null);
  const [mentionIds, setMentionIds] = useState<number[]>([]);
  const [suggestions, setSuggestions] = useState<MentionCandidate[]>([]);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});
  const [justCreatedIds, setJustCreatedIds] = useState<string[]>([]);
  const [likingComments, setLikingComments] = useState<Record<string, boolean>>({});
  const [showEmoji, setShowEmoji] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [gifQuery, setGifQuery] = useState("");
  const [gifResults, setGifResults] = useState<GiphyGifResult[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifError, setGifError] = useState<string | null>(null);
  const [selectedGif, setSelectedGif] = useState<GiphyGifResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const isBusy = pending || submitting;
  const inputRef = useRef<HTMLInputElement>(null);
  const emojiWrapRef = useRef<HTMLDivElement>(null);
  const gifPickerRef = useRef<HTMLDivElement>(null);
  const gifTriggerRef = useRef<HTMLButtonElement>(null);
  const gifSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setComments(initialComments);
  }, [initialComments]);

  useEffect(() => {
    setCount(initialCount);
  }, [initialCount]);

  useEffect(() => {
    if (!showEmoji && !showGifPicker) return;

    function handleOutsidePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (showEmoji && !emojiWrapRef.current?.contains(target)) {
        setShowEmoji(false);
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
        setShowEmoji(false);
        setShowGifPicker(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [showEmoji, showGifPicker]);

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

  function insertEmoji(emoji: string) {
    const input = inputRef.current;
    const start = input?.selectionStart ?? text.length;
    const end = input?.selectionEnd ?? text.length;
    const nextText = `${text.slice(0, start)}${emoji}${text.slice(end)}`.slice(0, 500);
    setText(nextText);
    setError(null);
    setShowEmoji(false);

    window.setTimeout(() => {
      if (!input) return;
      input.focus();
      const caret = Math.min(start + emoji.length, nextText.length);
      input.setSelectionRange(caret, caret);
    }, 0);
  }

  useEffect(() => {
    const match = text.match(/(?:^|\s)@([^\s@]*)$/);
    if (!match) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      const response = await fetch(`/api/users/mentions?q=${encodeURIComponent(match[1])}`);
      if (response.ok) setSuggestions((await response.json()).users as MentionCandidate[]);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [text]);

  function selectMention(candidate: MentionCandidate) {
    const match = text.match(/(?:^|\s)@([^\s@]*)$/);
    if (!match) return;
    const prefix = text.slice(0, text.length - match[0].length);
    setText(`${prefix} @${match[1] || candidate.name} `);
    setMentionIds((current) => current.includes(candidate.id) ? current : [...current, candidate.id]);
    setSuggestions([]);
    inputRef.current?.focus();
  }

  function replyTo(comment: FeedComment) {
    setActiveParent(comment);
    inputRef.current?.focus();
  }

  function removeComment(items: FeedComment[], commentId: string): { items: FeedComment[]; removed: number; found: boolean } {
    let removed = 0;
    let found = false;
    const next: FeedComment[] = [];
    for (const item of items) {
      if (item.id === commentId) {
        found = true;
        removed += 1 + countReplies(item.replies);
        continue;
      }
      const nested = removeComment(item.replies, commentId);
      found ||= nested.found;
      removed += nested.removed;
      next.push(nested.found ? { ...item, replies: nested.items } : item);
    }
    return { items: next, removed, found };
  }

  function countReplies(items: FeedComment[]): number {
    return items.reduce((total, item) => total + 1 + countReplies(item.replies), 0);
  }

  function onDelete(comment: FeedComment) {
    if (!window.confirm("Hapus komentar ini beserta balasannya?")) return;
    startTransition(async () => {
      const result = await deleteCommentAction({ commentId: Number(comment.id) });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setComments((current) => {
        const removed = removeComment(current, comment.id);
        setCount((value) => Math.max(0, value - removed.removed));
        return removed.items;
      });
      if (activeParent?.id === comment.id) setActiveParent(null);
    });
  }

  function startEdit(comment: FeedComment) {
    setEditingCommentId(comment.id);
    setEditText(comment.text);
    setError(null);
  }

  function cancelEdit() {
    setEditingCommentId(null);
    setEditText("");
  }

  function selectGif(gif: GiphyGifResult) {
    setSelectedGif(gif);
    setShowGifPicker(false);
    setShowEmoji(false);
    setError(null);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  function removeGif() {
    setSelectedGif(null);
  }

  function saveEdit(comment: FeedComment) {
    const value = editText.trim();
    if (!value && !comment.gifUrl) {
      setError("Komentar tidak boleh kosong.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await editCommentAction({ commentId: Number(comment.id), text: value });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setComments((current) => updateComment(current, comment.id, (item) => ({ ...item, text: result.text, isEdited: true })));
      cancelEdit();
    });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) return;
    const value = text.trim();
    if (!value && !selectedGif) {
      setError("Komentar atau GIF tidak boleh kosong.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const result = await createCommentAction({
        postId,
        text: value,
        parentId: activeParent ? Number(activeParent.id) : null,
        mentionUserIds: mentionIds,
        gif: selectedGif
          ? {
              provider: "giphy" as const,
              id: selectedGif.id,
              url: selectedGif.url,
              title: selectedGif.title,
              width: selectedGif.width,
              height: selectedGif.height,
            }
          : null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const parentRootId = activeParent ? findRootCommentId(comments, activeParent.id) : null;
      setComments((current) => appendComment(current, result.comment));
      if (parentRootId) {
        setExpandedReplies((current) => ({ ...current, [parentRootId]: true }));
      } else {
        setJustCreatedIds((current) => (current.includes(result.comment.id) ? current : [...current, result.comment.id]));
      }
      setCount(result.count);
      setText("");
      setMentionIds([]);
      setActiveParent(null);
      setShowEmoji(false);
      setShowGifPicker(false);
      setSelectedGif(null);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Gagal menyimpan komentar, coba lagi");
    } finally {
      setSubmitting(false);
    }
  }

  function toggleReplies(rootCommentId: string) {
    setExpandedReplies((current) => ({
      ...current,
      [rootCommentId]: !current[rootCommentId],
    }));
  }

  async function onToggleCommentLike(comment: FeedComment) {
    if (likingComments[comment.id]) return;

    const prevLiked = Boolean(comment.likedByViewer);
    const prevLikes = comment.likes;
    const optimisticLiked = !prevLiked;
    const optimisticCount = Math.max(0, prevLikes + (optimisticLiked ? 1 : -1));

    setError(null);
    setLikingComments((current) => ({ ...current, [comment.id]: true }));
    setComments((current) =>
      updateComment(current, comment.id, (item) => ({
        ...item,
        likedByViewer: optimisticLiked,
        likes: optimisticCount,
      })),
    );

    try {
      const result = await toggleCommentLikeAction({ commentId: Number(comment.id) });
      if (!result.ok) {
        setComments((current) =>
          updateComment(current, comment.id, (item) => ({
            ...item,
            likedByViewer: prevLiked,
            likes: prevLikes,
          })),
        );
        setError(result.error);
        return;
      }
      setComments((current) =>
        updateComment(current, comment.id, (item) => ({
          ...item,
          likedByViewer: result.liked,
          likes: result.count,
        })),
      );
    } catch {
      setComments((current) =>
        updateComment(current, comment.id, (item) => ({
          ...item,
          likedByViewer: prevLiked,
          likes: prevLikes,
        })),
      );
      setError("Gagal memperbarui like komentar, coba lagi");
    } finally {
      setLikingComments((current) => {
        const next = { ...current };
        delete next[comment.id];
        return next;
      });
    }
  }

  function renderCommentItem(
    comment: FeedComment,
    options: { hasBranch?: boolean; replyToName?: string } = {},
  ): React.ReactNode {
    const isEditing = editingCommentId === comment.id;
    return (
      <div className={`${styles.comment} ${options.hasBranch ? styles.commentHasReplies : ""}`}>
        <Link href={`/profil/${comment.authorId}`} className={styles.commentAuthorLink} aria-label={`Lihat profil ${comment.authorName}`}>
          <Avatar name={comment.authorName} src={comment.authorPhoto} size={26} />
        </Link>
        <div className={styles.commentBody}>
          <div className={styles.authorName}>
            <Link href={`/profil/${comment.authorId}`} className={styles.commentNameLink}>{comment.authorName}</Link>
            <TrustLevelBadge role={comment.authorRole ?? "USER"} trustScore={comment.authorTrustScore ?? 0} />
            <RoleBadge role={comment.authorRole ?? "USER"} userType={comment.authorType} />
            <span className={styles.time}>{comment.timeAgo}{comment.isEdited && <span className={styles.editedBadge}> (diedit)</span>}</span>
          </div>
          {options.replyToName && (
            <span className={styles.replyTargetBadge}>Membalas {options.replyToName}</span>
          )}
          {isEditing ? (
            <div className={styles.editInline}>
              <input
                value={editText}
                onChange={(event) => { setEditText(event.target.value); setError(null); }}
                maxLength={500}
                autoFocus
                disabled={isBusy}
                aria-label="Edit komentar"
              />
              <div className={styles.editInlineActions}>
                <button type="button" className={styles.editSaveButton} onClick={() => saveEdit(comment)} disabled={isBusy}>Simpan</button>
                <button type="button" className={styles.editCancelButton} onClick={cancelEdit} disabled={isBusy}>Batal</button>
              </div>
            </div>
          ) : (
            comment.text && <p>{renderText(comment.text, comment.mentions)}</p>
          )}
          {comment.gifUrl && (
            <div className={styles.commentGifWrap}>
              {/* URL berasal dari metadata upload GIF yang sudah divalidasi server. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={comment.gifUrl}
                alt={comment.text ? `GIF pada komentar ${comment.authorName}` : `GIF dari ${comment.authorName}`}
                className={styles.commentGif}
                loading="lazy"
              />
            </div>
          )}
          <div className={styles.commentActions}>
            <button
              type="button"
              className={`${styles.commentLikeButton} ${comment.likedByViewer ? styles.commentLikeButtonOn : ""}`}
              onClick={() => onToggleCommentLike(comment)}
              disabled={Boolean(likingComments[comment.id]) || isEditing}
              aria-pressed={Boolean(comment.likedByViewer)}
              aria-label={`Sukai komentar ${comment.authorName}${comment.likes > 0 ? ` (${comment.likes})` : ""}`}
            >
              <Heart size={13} fill={comment.likedByViewer ? "currentColor" : "none"} aria-hidden="true" />
              <span>{comment.likes > 0 ? comment.likes : "Suka"}</span>
            </button>
            <button type="button" className={styles.replyLink} onClick={() => replyTo(comment)} disabled={isEditing}>Balas</button>
            {comment.authorId === viewerId && <button type="button" className={styles.editCommentButton} onClick={() => startEdit(comment)} disabled={isBusy || isEditing}>Edit</button>}
            {(viewerRole === "ADMIN" || viewerRole === "MODERATOR" || comment.authorId === viewerId) && <button type="button" className={styles.deleteCommentButton} onClick={() => onDelete(comment)} disabled={isBusy || isEditing}>Hapus</button>}
          </div>
        </div>
      </div>
    );
  }

  function renderCommentThread(comment: FeedComment): React.ReactNode {
    const flatReplies = flattenReplies(comment.replies, comment.id, comment.authorName);
    const hasReplies = flatReplies.length > 0;
    const isExpanded = Boolean(expandedReplies[comment.id]);

    return (
      <div className={styles.commentThread} key={comment.id}>
        {renderCommentItem(comment, { hasBranch: hasReplies })}
        {hasReplies && (
          <div className={styles.repliesBranch}>
            {!isExpanded ? (
              <div className={styles.replyBranchItem}>
                <button
                  type="button"
                  className={styles.viewRepliesButton}
                  onClick={() => toggleReplies(comment.id)}
                  aria-expanded={false}
                >
                  <ChevronDown size={15} aria-hidden="true" />
                  <span>Lihat {flatReplies.length} balasan</span>
                </button>
              </div>
            ) : (
              <>
                {flatReplies.map(({ comment: reply, replyToName }) => (
                  <div className={styles.replyBranchItem} key={reply.id}>
                    {renderCommentItem(reply, { replyToName })}
                  </div>
                ))}
                <div className={styles.replyBranchItem}>
                  <button
                    type="button"
                    className={styles.viewRepliesButton}
                    onClick={() => toggleReplies(comment.id)}
                    aria-expanded={true}
                  >
                    <ChevronUp size={15} aria-hidden="true" />
                    <span>Sembunyikan balasan</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  const visibleComments = previewLimit
    ? selectTopLikedComments(comments, previewLimit, new Set(justCreatedIds))
    : comments;
  const hasMoreComments = Boolean(previewLimit && comments.length > visibleComments.length);

  return (
    <>
      <button type="button" className={styles.commentsToggle} aria-expanded={!collapsed} onClick={() => setCollapsed((value) => !value)}>
        {collapsed ? "Buka balasan" : "Tutup balasan"}
      </button>
      {!collapsed && <>
        {visibleComments.map((comment) => renderCommentThread(comment))}
        {hasMoreComments && (
          <Link href={`/beranda/post/${postId}`} className={styles.viewAllCommentsLink}>
            Lihat semua {count} komentar
          </Link>
        )}
        {activeParent && <div className={styles.replyingTo}>Membalas {activeParent.authorName}<button type="button" onClick={() => setActiveParent(null)} aria-label="Batal membalas"><X size={14} /></button></div>}
        {selectedGif && (
          <div className={styles.commentGifPreview}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={selectedGif.previewUrl} alt={selectedGif.title || "Pratinjau GIF komentar"} />
            <button
              type="button"
              className={styles.removeCommentGif}
              onClick={removeGif}
              aria-label="Hapus GIF"
              disabled={isBusy}
            >
              <X size={14} aria-hidden="true" />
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
                  <LoaderCircle className={styles.replySpinner} size={20} aria-hidden="true" />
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
                      onClick={() => selectGif(gif)}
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
        <form className={`${styles.reply} ${fixedComposer ? styles.replyFixed : ""}`} onSubmit={onSubmit}>
          <div className={styles.replyTools}>
            <div ref={emojiWrapRef} className={styles.emojiWrap}>
              <button
                type="button"
                className={`${styles.emojiTrigger} ${showEmoji ? styles.emojiTriggerActive : ""}`}
                onClick={() => {
                  setShowGifPicker(false);
                  setShowEmoji((value) => !value);
                }}
                aria-label="Pilih emotikon"
                aria-expanded={showEmoji}
                disabled={isBusy}
              >
                <Smile size={20} aria-hidden="true" />
              </button>
              {showEmoji && (
                <div className={styles.commentEmojiPicker} role="dialog" aria-label="Pilih emotikon">
                  {COMMENT_EMOJIS.map((emoji) => (
                    <button
                      type="button"
                      key={emoji}
                      onClick={() => insertEmoji(emoji)}
                      aria-label={`Sisipkan emotikon ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              ref={gifTriggerRef}
              type="button"
              className={`${styles.gifTrigger} ${showGifPicker || selectedGif ? styles.gifTriggerActive : ""}`}
              onClick={() => {
                setShowEmoji(false);
                setShowGifPicker((value) => !value);
              }}
              aria-label="Pilih GIF dari Giphy"
              aria-expanded={showGifPicker}
              disabled={isBusy}
            >
              <span className={styles.gifIconBadge} aria-hidden="true">GIF</span>
            </button>
          </div>
          <label className={styles.visuallyHidden} htmlFor={`comment-${postId}`}>Tulis komentar</label>
          <input ref={inputRef} id={`comment-${postId}`} value={text} onChange={(event) => { setText(event.target.value); setError(null); }} placeholder={activeParent ? "Tulis balasan...." : "Tulis Komentar...."} maxLength={500} disabled={isBusy} aria-invalid={Boolean(error)} />
          <button type="submit" className={styles.replySubmit} disabled={isBusy} aria-label="Kirim komentar">{isBusy ? <LoaderCircle className={styles.replySpinner} size={20} aria-hidden="true" /> : <Send size={20} aria-hidden="true" />}</button>
          {suggestions.length > 0 && <div className={styles.mentionSuggestions}>{suggestions.map((candidate) => <button type="button" key={candidate.id} onClick={() => selectMention(candidate)}><Avatar name={candidate.name} src={candidate.photo} size={24} /><span>{candidate.name}<small>@{candidate.username}</small></span></button>)}</div>}
        </form>
        {error && <p id={`comment-error-${postId}`} className={styles.commentError} role="alert">{error}</p>}
      </>}
      <span className={styles.visuallyHidden} aria-live="polite">{count} komentar</span>
    </>
  );
}
