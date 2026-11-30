import Link from "next/link";
import { Heart } from "lucide-react";
import { PostCard } from "@/components/forum/post-card";
import { LikedEventsSection } from "@/components/event/liked-events-section";
import { getCurrentUser } from "@/lib/auth/guards";
import { getLikedPosts } from "@/modules/forum/queries";
import { getJoinedGroups, getLikedEvents } from "@/modules/event/queries";
import styles from "./disukai.module.css";

export default async function DiSukaiPage() {
  const [posts, user] = await Promise.all([getLikedPosts(), getCurrentUser()]);
  const [likedEvents, joinedGroups] = user
    ? await Promise.all([getLikedEvents(user.id), getJoinedGroups(user.id)])
    : [[], []];
  const hasAny = posts.length > 0 || likedEvents.length > 0;

  return (
    <div className={styles.page}>
      {!hasAny ? (
        <section className={styles.empty} aria-labelledby="liked-empty-title">
          <span className={styles.emptyIcon} aria-hidden="true"><Heart size={26} /></span>
          <h2 id="liked-empty-title" className={styles.emptyTitle}>Belum ada postingan atau event yang disukai</h2>
          <p className={styles.emptyText}>Postingan dan event yang kamu sukai akan muncul di halaman ini.</p>
          <div className={styles.emptyLinks}>
            <Link href="/beranda" className={styles.link}>Jelajahi beranda</Link>
            <Link href="/event" className={styles.link}>Jelajahi event</Link>
          </div>
        </section>
      ) : (
        <>
          {likedEvents.length > 0 && user && (
            <section className={styles.section} aria-labelledby="liked-events-title">
              <header className={styles.header}>
                <h1 id="liked-events-title" className={styles.title}>Event yang Disukai</h1>
                <span className={styles.count}>{likedEvents.length} event</span>
              </header>
              <LikedEventsSection
                initialEvents={likedEvents}
                joinedGroups={joinedGroups}
                currentUserId={user.id}
              />
            </section>
          )}

          {posts.length > 0 && (
            <section className={styles.section} aria-labelledby="liked-posts-title">
              <header className={styles.header}>
                <h2 id="liked-posts-title" className={styles.title}>Postingan yang Disukai</h2>
                <span className={styles.count}>{posts.length} postingan</span>
              </header>
              {posts.map((post) => (
                <PostCard key={post.id} post={post} viewerRole={user?.role} viewerId={user?.id} />
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}
