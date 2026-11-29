"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { Role } from "@/generated/prisma/enums";
import type { FeedPost } from "@/modules/forum/types";
import { applyForumEventToPost } from "@/lib/forum/feed-state";
import type { ForumRealtimeEvent } from "@/lib/realtime/forum-types";
import { useForumWebSocket } from "@/lib/realtime/use-forum-ws";
import { ForumPostDetail } from "./forum-post-detail";
import styles from "./forum-realtime.module.css";

type ForumPostDetailLiveProps = {
  initialPost: FeedPost;
  viewerRole?: Role;
  viewerId?: number;
};

/** Live wrapper for single-post detail view so likes, edits, and comments sync over WebSocket. */
export function ForumPostDetailLive({
  initialPost,
  viewerRole,
  viewerId,
}: ForumPostDetailLiveProps) {
  const [post, setPost] = useState<FeedPost | null>(initialPost);

  useEffect(() => {
    setPost(initialPost);
  }, [initialPost]);

  const handleEvent = useCallback(
    (event: ForumRealtimeEvent) => {
      setPost((current) => {
        if (!current) return null;
        return applyForumEventToPost(current, event, viewerId);
      });
    },
    [viewerId],
  );

  useForumWebSocket(handleEvent);

  if (!post) {
    return (
      <section className={styles.deletedCard} role="status">
        <strong>Postingan telah dihapus</strong>
        <p>Postingan ini sudah tidak tersedia di forum.</p>
        <Link href="/beranda" className={styles.backHomeLink}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Kembali ke Beranda</span>
        </Link>
      </section>
    );
  }

  return <ForumPostDetail post={post} viewerRole={viewerRole} viewerId={viewerId} />;
}
