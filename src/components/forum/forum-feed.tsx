"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import type { Role } from "@/generated/prisma/enums";
import type { FeedPost } from "@/modules/forum/types";
import { applyForumEventToFeed } from "@/lib/forum/feed-state";
import type { ForumRealtimeEvent } from "@/lib/realtime/forum-types";
import { useForumWebSocket } from "@/lib/realtime/use-forum-ws";
import { Composer } from "./composer";
import { PostCard } from "./post-card";
import styles from "./forum-realtime.module.css";

type ForumEventOption = {
  title: string;
  date: string;
  time: string;
  location: string;
};

type ForumFeedProps = {
  initialPosts: FeedPost[];
  user: {
    id?: number;
    name: string;
    fotoProfil?: string | null;
    role?: Role;
  };
  events: ForumEventOption[];
};

/** Realtime forum feed powered by WebSocket (/ws/forum) for instant post, like, and comment updates. */
export function ForumFeed({ initialPosts, user, events }: ForumFeedProps) {
  const [posts, setPosts] = useState<FeedPost[]>(initialPosts);
  const [queuedPosts, setQueuedPosts] = useState<FeedPost[]>([]);
  const feedTopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPosts(initialPosts);
  }, [initialPosts]);

  const handleRealtimeEvent = useCallback(
    (event: ForumRealtimeEvent) => {
      if (event.type === "post:created") {
        const isOwnPost = user.id !== undefined && event.post.authorId === user.id;
        const topRect = feedTopRef.current?.getBoundingClientRect();
        const isNearTop = !topRect || topRect.top >= -140;

        if (isOwnPost || isNearTop) {
          setPosts((current) => applyForumEventToFeed(current, event, user.id));
        } else {
          setQueuedPosts((current) => {
            if (current.some((item) => item.id === event.post.id)) return current;
            return [event.post, ...current];
          });
        }
        return;
      }

      if (event.type === "post:deleted") {
        setQueuedPosts((current) => current.filter((item) => item.id !== event.postId));
      } else {
        setQueuedPosts((current) => applyForumEventToFeed(current, event, user.id));
      }

      setPosts((current) => applyForumEventToFeed(current, event, user.id));
    },
    [user.id],
  );

  useForumWebSocket(handleRealtimeEvent);

  function flushQueuedPosts() {
    if (queuedPosts.length === 0) return;
    setPosts((current) => {
      const existingIds = new Set(current.map((item) => item.id));
      const fresh = queuedPosts.filter((item) => !existingIds.has(item.id));
      return [...fresh, ...current];
    });
    setQueuedPosts([]);
    feedTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <>
      <div ref={feedTopRef} />
      <Composer
        user={{ name: user.name, fotoProfil: user.fotoProfil }}
        events={events}
      />

      {queuedPosts.length > 0 && (
        <button
          type="button"
          className={styles.newPostsBanner}
          onClick={flushQueuedPosts}
        >
          <ArrowUp size={14} aria-hidden="true" />
          <span>{queuedPosts.length} postingan baru · Tampilkan</span>
        </button>
      )}

      {posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          viewerRole={user.role}
          viewerId={user.id}
          previewCommentLimit={2}
        />
      ))}
    </>
  );
}
