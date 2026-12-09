import Link from "next/link";
import type { ReactNode } from "react";
import { Calendar, MapPin, MessageSquare, MoreVertical } from "lucide-react";
import { splitHashtagText } from "@/lib/forum/hashtags";
import { Avatar } from "@/components/ui/avatar";
import { RoleBadge } from "@/components/ui/role-badge";
import { TrustLevelBadge } from "@/components/ui/trust-level-badge";
import type { Role } from "@/generated/prisma/enums";
import type { FeedMention, FeedPost } from "@/modules/forum/types";
import { PostLikeButton } from "./post-like-button";
import { PostComments } from "./post-comments";
import { PostShareButton } from "./post-share-button";
import { PollCard } from "./poll-card";
import { DeletePostButton } from "./delete-post-button";
import { EditPostButton } from "./edit-post-button";
import { ReportPostButton } from "./report-post-button";
import styles from "./post-card.module.css";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderPostText(text: string, mentions: FeedMention[]) {
  const mentionsByAlias = new Map<string, FeedMention>();
  for (const mention of mentions) {
    mentionsByAlias.set(mention.name.trim().toLowerCase(), mention);
    mentionsByAlias.set(mention.username.trim().toLowerCase(), mention);
  }

  const aliases = [...mentionsByAlias.keys()]
    .filter(Boolean)
    .sort((left, right) => right.length - left.length);
  const mentionPattern = aliases.length
    ? new RegExp(`@(?:${aliases.map(escapeRegExp).join("|")})(?=$|[\\s.,!?;:])`, "gi")
    : null;

  return splitHashtagText(text).flatMap((part, partIndex) => {
    if (part.hashtag) {
      return <Link key={`${part.hashtag}-${partIndex}`} href={`/search?q=${encodeURIComponent(part.hashtag)}`} className={styles.hashtag}>{part.text}</Link>;
    }

    if (!mentionPattern) return <span key={partIndex}>{part.text}</span>;
    const output: ReactNode[] = [];
    let cursor = 0;
    let match: RegExpExecArray | null;
    mentionPattern.lastIndex = 0;
    while ((match = mentionPattern.exec(part.text)) !== null) {
      if (match.index > cursor) output.push(<span key={`${partIndex}-text-${cursor}`}>{part.text.slice(cursor, match.index)}</span>);
      const alias = match[0].slice(1).toLowerCase();
      const mention = mentionsByAlias.get(alias);
      output.push(mention ? <Link className={styles.mention} href={`/profil/${mention.userId}`} key={`${partIndex}-mention-${match.index}`}>{match[0]}</Link> : <span key={`${partIndex}-plain-${match.index}`}>{match[0]}</span>);
      cursor = match.index + match[0].length;
    }
    if (cursor < part.text.length) output.push(<span key={`${partIndex}-tail`}>{part.text.slice(cursor)}</span>);
    return output.length ? output : <span key={partIndex}>{part.text}</span>;
  });
}

export function PostCard({
  post,
  viewerRole,
  viewerId,
  previewCommentLimit,
}: {
  post: FeedPost;
  viewerRole?: Role;
  viewerId?: number;
  previewCommentLimit?: number;
}) {
  const canDelete = viewerId === post.authorId || viewerRole === "MODERATOR" || viewerRole === "ADMIN";
  const canEdit = viewerId === post.authorId;
  const canReport = viewerRole !== "ADMIN" && viewerId !== post.authorId;

  return (
    <article className={styles.card}>
      <header className={styles.head}>
        <Link href={`/profil/${post.authorId}`} className={styles.authorLink} aria-label={`Lihat profil ${post.authorName}`}>
          <Avatar name={post.authorName} src={post.authorPhoto} size={42} />
          <div className={styles.who}>
          <div className={styles.authorName}>
            <strong>{post.authorName}</strong>
            <TrustLevelBadge role={post.authorRole ?? "USER"} trustScore={post.authorTrustScore ?? 0} />
            <RoleBadge role={post.authorRole ?? "USER"} userType={post.authorType} />
          </div>
          <span>{post.authorMajor}</span>
            <span className={styles.time}>{post.timeAgo}{post.isEdited && <span className={styles.editedBadge}> (diedit)</span>}</span>
          </div>
        </Link>
        {(canDelete || canEdit) ? (
          <details className={styles.moreMenu}>
            <summary className={styles.more} aria-label="Opsi postingan"><MoreVertical size={18} /></summary>
            {canEdit && <EditPostButton postId={Number(post.id)} currentText={post.text} />}
            {canDelete && <DeletePostButton postId={Number(post.id)} />}
            {canReport && <ReportPostButton postId={Number(post.id)} />}
          </details>
        ) : canReport ? (
          <details className={styles.moreMenu}>
            <summary className={styles.more} aria-label="Opsi postingan"><MoreVertical size={18} /></summary>
            <ReportPostButton postId={Number(post.id)} />
          </details>
        ) : null}
      </header>

      {post.text && <p className={styles.text}>{renderPostText(post.text, post.mentions)}</p>}
      {post.location && <a className={styles.attachment} href={post.location.url ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(post.location.label)}`} target="_blank" rel="noreferrer"><MapPin size={16} /> {post.location.label}</a>}
      {post.event && <div className={styles.attachment}><Calendar size={16} /> <strong>{post.event.title}</strong> · {post.event.date} {post.event.time} · {post.event.location}</div>}
      {post.poll && <PollCard poll={post.poll} />}

      {post.imageUrl && (
        <div className={styles.image}>
          {/* URL berasal dari metadata media yang sudah divalidasi server. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={post.imageUrl} alt={`Foto postingan dari ${post.authorName}`} />
        </div>
      )}

      {post.videoUrl && (
        <video className={styles.video} controls preload="metadata">
          <source src={post.videoUrl} />
          Browser Anda tidak mendukung pemutar video.
        </video>
      )}

      <div className={styles.actions}>
        <PostLikeButton
          postId={Number(post.id)}
          initialLiked={post.likedByViewer ?? false}
          initialCount={post.likes}
        />
        <Link
          href={`/beranda/post/${post.id}`}
          className={`${styles.stat} ${styles.commentLink}`}
          aria-label={`Lihat ${post.commentCount} komentar`}
        >
          <MessageSquare size={20} aria-hidden="true" /> {post.commentCount}
        </Link>
        <PostShareButton postId={Number(post.id)} text={post.text} />
      </div>

      <hr className={styles.divider} />

      <PostComments
        postId={Number(post.id)}
        initialComments={post.comments}
        initialCount={post.commentCount}
        viewerId={viewerId}
        viewerRole={viewerRole}
        previewLimit={previewCommentLimit}
      />
    </article>
  );
}
