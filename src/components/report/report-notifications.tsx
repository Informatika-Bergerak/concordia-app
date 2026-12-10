"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { markReportStatusNotificationReadAction } from "@/modules/report/actions";
import { STATUS_LABELS } from "@/modules/report/constants";
import { formatReportDateTime } from "@/modules/report/format";
import type { ReportStatusNotificationItem } from "@/modules/report/types";
import styles from "./report-notifications.module.css";

export function ReportNotifications({
  items,
  viewerRole,
}: {
  items: ReportStatusNotificationItem[];
  viewerRole: "USER" | "MODERATOR" | "ADMIN";
}) {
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
    return <p className={styles.empty}>Belum ada notifikasi.</p>;
  }

  return (
    <div className={styles.list}>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {notifications.map((item) => {
        const href =
          item.fromStatus !== null
            ? `/laporan/${item.reportSlug}`
            : viewerRole === "ADMIN"
              ? "/admin/laporan?status=UNVERIFIED"
              : item.reportCategory === "KONTEN_FORUM"
                ? "/moderator"
                : item.canOpenReport
                  ? `/laporan/${item.reportSlug}`
                  : null;

        return (
          <article
            key={item.id}
            className={`${styles.item} ${item.isRead ? "" : styles.itemUnread}`}
          >
            <div className={styles.itemHead}>
              <h2 className={styles.title}>{item.reportTitle}</h2>
              {!item.isRead && <span className={styles.unreadTag}>Baru</span>}
            </div>
            <p className={styles.message}>
              {item.fromStatus === null
                ? "Laporan baru telah diterima dan menunggu verifikasi."
                : <>Status laporan berubah dari <strong>{STATUS_LABELS[item.fromStatus]}</strong> menjadi <strong>{STATUS_LABELS[item.toStatus]}</strong>.</>}
            </p>
            <p className={styles.date}>{formatReportDateTime(item.createdAt)}</p>
            <div className={styles.actions}>
              {href && (
                <Link href={href} className={styles.link}>
                  {item.fromStatus === null
                    ? viewerRole === "ADMIN"
                      ? "Buka antrean verifikasi"
                      : item.reportCategory === "KONTEN_FORUM"
                        ? "Buka moderasi"
                        : "Lihat laporan"
                    : "Lihat laporan"}
                </Link>
              )}
              {!href && item.fromStatus === null && viewerRole === "MODERATOR" && (
                <span className={styles.date}>Detail laporan ini hanya dapat dibuka oleh admin.</span>
              )}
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
        );
      })}
    </div>
  );
}
