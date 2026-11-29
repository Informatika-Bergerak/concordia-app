import Link from "next/link";
import { Calendar, MapPin, MessageSquare, MoreVertical } from "lucide-react";
import { splitHashtagText } from "@/lib/forum/hashtags";
import { Avatar } from "@/components/ui/avatar";
import { RoleBadge } from "@/components/ui/role-badge";
import { TrustLevelBadge } from "@/components/ui/trust-level-badge";
import type { Role } from "@/generated/prisma/enums";
import type { FeedPost } from "@/modules/forum/types";
import { PostLikeButton } from "./post-like-button";
import { PostComments } from "./post-comments";
import { PostShareButton } from "./post-share-button";
import { DeletePostButton } from "./delete-post-button";
import { EditPostButton } from "./edit-post-button";
import { ReportPostButton } from "./report-post-button";
import styles from "./post-card.module.css";

function renderPostText(text: string) {
  return splitHashtagText(text).map((part, index) => part.hashtag ? (
    <Link key={`${part.hashtag}-${index}`} href={`/search?q=${encodeURIComponent(part.hashtag)}`} className={styles.hashtag}>
      {part.text}
    </Link>
  ) : <span key={`text-${index}`}>{part.text}</span>);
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

  return (
    <article className={styles.card}>
      <header className={styles.head}>
        <Link href={`/profil/${post.authorId}`} className={styles.authorLink} aria-label={`Lihat profil ${post.authorName}`}>
          <Avatar name={post.authorName} size={42} />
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
            {viewerId !== post.authorId && <ReportPostButton postId={Number(post.id)} />}
          </details>
        ) : (
          <details className={styles.moreMenu}>
            <summary className={styles.more} aria-label="Opsi postingan"><MoreVertical size={18} /></summary>
            <ReportPostButton postId={Number(post.id)} />
          </details>
        )}
      </header>

      <p className={styles.text}>{renderPostText(post.text)}</p>
      {post.mentions.length > 0 && (
        <div className={styles.taggedPeople}>
          <span className={styles.mentionList}>
            {post.mentions.map((mention) => (
              <Link className={styles.mention} href={`/profil/${mention.userId}`} key={mention.userId}>
                @{mention.name}
              </Link>
            ))}
          </span>
        </div>
      )}
      {post.location && <a className={styles.attachment} href={post.location.url ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(post.location.label)}`} target="_blank" rel="noreferrer"><MapPin size={16} /> {post.location.label}</a>}
      {post.event && <div className={styles.attachment}><Calendar size={16} /> <strong>{post.event.title}</strong> · {post.event.date} {post.event.time} · {post.event.location}</div>}
      {post.poll && <div className={styles.poll}><strong>{post.poll.question}</strong>{post.poll.options.map((option) => <div key={option.id} className={styles.pollOption}>{option.text}<span>{option.votes}</span></div>)}</div>}

      {post.imageUrl && (
        <div className={styles.image}>
          {/* URL berasal dari metadata media yang sudah divalidasi server. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={post.imageUrl} alt={`Foto postingan dari ${post.authorName}`} />
        </div>
      )}

      {post.audioUrl && (
        <audio className={styles.audio} controls preload="metadata">
          <source src={post.audioUrl} />
          Browser Anda tidak mendukung pemutar audio.
        </audio>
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
