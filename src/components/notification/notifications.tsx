"use client";

import { Bell, CheckCheck, FileWarning, Heart, MessageCircle, Reply, UserPlus, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useRealtimeRefresh } from "@/lib/realtime/use-realtime";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/modules/notification/actions";
import type { NotificationItem } from "@/modules/notification/types";
import styles from "./notifications.module.css";

function when(value: string) {
  const minutes = Math.round((new Date(value).getTime() - Date.now()) / 60_000);
  if (Math.abs(minutes) < 60) return new Intl.RelativeTimeFormat("id", { numeric: "auto" }).format(minutes, "minute");
  if (Math.abs(minutes) < 24 * 60) return new Intl.RelativeTimeFormat("id", { numeric: "auto" }).format(Math.round(minutes / 60), "hour");
  return new Intl.RelativeTimeFormat("id", { numeric: "auto" }).format(Math.round(minutes / (24 * 60)), "day");
}

function iconFor(kind: string) {
  if (kind === "forum.postLike" || kind === "forum.commentLike") return Heart;
  if (kind === "forum.reply") return Reply;
  if (kind === "forum.comment" || kind === "forum.mention") return MessageCircle;
  if (kind.startsWith("friend.")) return UserPlus;
  if (kind.startsWith("group.")) return UsersRound;
  return FileWarning;
}

export function Notifications({ items }: { items: NotificationItem[] }) {
  const router = useRouter();
  const [notifications, setNotifications] = useState(items);
  const [pending, startTransition] = useTransition();
  useRealtimeRefresh([], { includeUser: true, types: ["notification.", "report."] });

  useEffect(() => setNotifications(items), [items]);
  const unread = notifications.some((item) => !item.isRead);

  function markRead(item: NotificationItem) {
    startTransition(async () => {
      const result = await markNotificationReadAction({ notificationId: item.id, source: item.source });
      if (result.ok) setNotifications((current) => current.map((currentItem) => currentItem.id === item.id && currentItem.source === item.source ? { ...currentItem, isRead: true } : currentItem));
      router.refresh();
    });
  }

  function markAllRead() {
    startTransition(async () => {
      await markAllNotificationsReadAction();
      setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
      router.refresh();
    });
  }

  return (
    <section className={styles.panel} aria-label="Daftar notifikasi">
      <header className={styles.header}>
        <div><h1>Notifikasi</h1><p>Pembaruan penting untuk Anda</p></div>
        {unread && <button type="button" onClick={markAllRead} disabled={pending}><CheckCheck size={17} aria-hidden="true" /> Tandai semua dibaca</button>}
      </header>
      {notifications.length === 0 ? (
        <div className={styles.empty}><Bell size={32} aria-hidden="true" /><strong>Belum ada notifikasi</strong><p>Kabar terbaru akan muncul di sini.</p></div>
      ) : <div className={styles.list}>{notifications.map((item) => {
        const Icon = iconFor(item.kind);
        const content = <><span className={styles.avatar} aria-hidden="true"><Icon size={21} /></span><span className={styles.copy}><strong>{item.title}</strong><span>{item.body}</span><time dateTime={item.createdAt}>{when(item.createdAt)}</time></span>{!item.isRead && <span className={styles.unreadDot} aria-label="Belum dibaca" />}</>;
        return item.href ? (
          <Link key={`${item.source}-${item.id}`} href={item.href} className={`${styles.item} ${item.isRead ? "" : styles.unread}`} onClick={() => !item.isRead && markRead(item)}>{content}</Link>
        ) : (
          <button key={`${item.source}-${item.id}`} type="button" className={`${styles.item} ${item.isRead ? "" : styles.unread}`} onClick={() => markRead(item)} disabled={pending}>{content}</button>
        );
      })}</div>}
    </section>
  );
}
