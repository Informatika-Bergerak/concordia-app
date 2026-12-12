"use client";

import { Bell, CheckCheck } from "lucide-react";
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
  return new Intl.RelativeTimeFormat("id", { numeric: "auto" }).format(Math.round(minutes / 60), "hour");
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
    <section className={styles.list} aria-label="Daftar notifikasi">
      <header className={styles.header}>
        <h1>Notifikasi</h1>
        {unread && <button type="button" onClick={markAllRead} disabled={pending}><CheckCheck size={17} aria-hidden="true" /> Tandai semua dibaca</button>}
      </header>
      {notifications.length === 0 ? (
        <div className={styles.empty}><Bell size={28} aria-hidden="true" /><p>Belum ada notifikasi.</p></div>
      ) : notifications.map((item) => {
        const content = <><strong>{item.title}</strong><span>{item.body}</span><time dateTime={item.createdAt}>{when(item.createdAt)}</time></>;
        return item.href ? (
          <Link key={`${item.source}-${item.id}`} href={item.href} className={`${styles.item} ${item.isRead ? "" : styles.unread}`} onClick={() => !item.isRead && markRead(item)}>{content}</Link>
        ) : (
          <button key={`${item.source}-${item.id}`} type="button" className={`${styles.item} ${item.isRead ? "" : styles.unread}`} onClick={() => markRead(item)} disabled={pending}>{content}</button>
        );
      })}
    </section>
  );
}
