"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { markReportStatusNotificationReadAction } from "@/modules/report/actions";
import { STATUS_LABELS } from "@/modules/report/constants";
import { formatReportDateTime } from "@/modules/report/format";
import type { ReportStatusNotificationItem } from "@/modules/report/types";
import styles from "./report-notifications.module.css";

export function ReportNotifications({ items }: { items: ReportStatusNotificationItem[] }) {
  const router = useRouter();
  const [notifications, setNotifications] = useState(items);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setNotifications(items);
  }, [items]);

  function markRead(notificationId: number) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await markReportStatusNotificationReadAction({ notificationId });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setNotifications((current) =>
          current.map((item) => item.id === notificationId ? { ...item, isRead: true } : item),
        );
        router.refresh();
      } catch {
        setError("Gagal memperbarui notifikasi, coba lagi.");
      }
    });
  }

  if (notifications.length === 0) {
    return <p className={styles.empty}>Belum ada notifikasi perubahan status laporan.</p>;
  }

  return (
    <div className={styles.list}>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {notifications.map((item) => (
        <article
          key={item.id}
          className={`${styles.item} ${item.isRead ? "" : styles.itemUnread}`}
        >
          <div className={styles.itemHead}>
            <h2 className={styles.title}>{item.reportTitle}</h2>
            {!item.isRead && <span className={styles.unreadTag}>Baru</span>}
          </div>
          <p className={styles.message}>
            Status laporan berubah dari{" "}
            <strong>{item.fromStatus ? STATUS_LABELS[item.fromStatus] : "status sebelumnya"}</strong>
            {" "}menjadi <strong>{STATUS_LABELS[item.toStatus]}</strong>.
          </p>
          <p className={styles.date}>{formatReportDateTime(item.createdAt)}</p>
          <div className={styles.actions}>
            <Link href={`/laporan/${item.reportSlug}`} className={styles.link}>
              Lihat laporan
            </Link>
            {!item.isRead && (
              <button
                type="button"
                className={styles.readButton}
                onClick={() => markRead(item.id)}
                disabled={pending}
              >
                Tandai dibaca
              </button>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
