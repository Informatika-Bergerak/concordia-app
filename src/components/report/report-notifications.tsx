"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { markReportStatusNotificationReadAction } from "@/modules/report/actions";
import { markEventModerationNotificationReadAction } from "@/modules/event/actions";
import { STATUS_LABELS } from "@/modules/report/constants";
import { formatReportDateTime } from "@/modules/report/format";
import type { EventModerationNotificationItem } from "@/modules/event/types";
import type { ReportStatusNotificationItem } from "@/modules/report/types";
import styles from "./report-notifications.module.css";

export function ReportNotifications({
  items,
  eventItems = [],
  viewerRole,
}: {
  items: ReportStatusNotificationItem[];
  eventItems?: EventModerationNotificationItem[];
  viewerRole: "USER" | "MODERATOR" | "ADMIN";
}) {
  const router = useRouter();
  const [notifications, setNotifications] = useState(items);
  const [eventNotifications, setEventNotifications] = useState(eventItems);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setNotifications(items);
  }, [items]);

  useEffect(() => {
    setEventNotifications(eventItems);
  }, [eventItems]);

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

  function markEventRead(notificationId: number) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await markEventModerationNotificationReadAction({ notificationId });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setEventNotifications((current) =>
          current.map((item) => item.id === notificationId ? { ...item, isRead: true } : item),
        );
        router.refresh();
      } catch {
        setError("Gagal memperbarui notifikasi, coba lagi.");
      }
    });
  }

  const combined = [
    ...notifications.map((item) => ({ kind: "report" as const, createdAt: item.createdAt, item })),
    ...eventNotifications.map((item) => ({ kind: "event" as const, createdAt: item.createdAt, item })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  if (combined.length === 0) {
    return <p className={styles.empty}>Belum ada notifikasi.</p>;
  }

  return (
    <div className={styles.list}>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {combined.map((entry) => {
        if (entry.kind === "event") {
          const item = entry.item;
          const message =
            item.decision === "PENDING"
              ? "Event baru telah diterima dan menunggu verifikasi."
              : item.decision === "APPROVED"
                ? "Event Anda telah disetujui dan dipublikasikan ke publik."
                : "Pengajuan event Anda ditolak oleh moderator/admin.";
          const href =
            item.decision === "PENDING"
              ? "/moderator"
              : item.decision === "APPROVED"
                ? `/event?event=${item.eventId}`
                : null;
          const linkLabel = item.decision === "PENDING" ? "Buka moderasi" : "Lihat event";

          return (
            <article
              key={`event-${item.id}`}
              className={`${styles.item} ${item.isRead ? "" : styles.itemUnread}`}
            >
              <div className={styles.itemHead}>
                <h2 className={styles.title}>{item.eventTitle}</h2>
                {!item.isRead && <span className={styles.unreadTag}>Baru</span>}
              </div>
              <p className={styles.message}>{message}</p>
              <p className={styles.date}>{formatReportDateTime(item.createdAt)}</p>
              <div className={styles.actions}>
                {href && (
                  <Link href={href} className={styles.link}>
                    {linkLabel}
                  </Link>
                )}
                {!item.isRead && (
                  <button
                    type="button"
                    className={styles.readButton}
                    onClick={() => markEventRead(item.id)}
                    disabled={pending}
                  >
                    Tandai dibaca
                  </button>
                )}
              </div>
            </article>
          );
        }

        const item = entry.item;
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
            key={`report-${item.id}`}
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
