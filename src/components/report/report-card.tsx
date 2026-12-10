import Link from "next/link";
import { CalendarDays, EyeOff, Globe, Lock, MapPin, UserRound } from "lucide-react";
import { categoryDisplayLabel, VISIBILITY_LABELS } from "@/modules/report/constants";
import { formatReportDateShort } from "@/modules/report/format";
import { supportBlockReason, type ViewerRole } from "@/modules/report/rules";
import type { ReportItem, ReportVisibility } from "@/modules/report/types";
import styles from "./report.module.css";
import { PhotoViewer } from "./photo-viewer";
import { StatusBadge } from "./status-badge";
import { SupportButton } from "./support-button";

const VISIBILITY_ICON = { PUBLIC: Globe, ANONYMOUS: EyeOff, PRIVATE: Lock } as const;

export function ReportCard({ report, viewerRole }: { report: ReportItem; viewerRole: ViewerRole }) {
  // Identitas pelapor hanya tampil bila laporan berstatus Public.
  const author =
    report.visibility === "PUBLIC" && report.authorName ? report.authorName : "Anonymous";
  const VisibilityIcon = VISIBILITY_ICON[report.visibility as ReportVisibility];
  const canSupport =
    supportBlockReason(viewerRole, {
      isOwn: report.isMine,
      visibility: report.visibility,
      status: report.status,
    }) === null;

  return (
    <article className={styles.card}>
      <div className={styles.cardHead}>
        <span className={styles.category}>{categoryDisplayLabel(report.category, report.categoryOther)}</span>
        <StatusBadge status={report.status} />
      </div>

      <div className={styles.cardBody}>
        <div className={styles.cardText}>
          <h3 className={styles.cardTitle}>
            <Link href={`/laporan/${report.slug ?? report.id}`} className={styles.cardLink}>
              {report.title}
            </Link>
          </h3>
          <p className={styles.desc}>{report.description}</p>
        </div>
        {report.coverImage && (
          <PhotoViewer
            src={report.coverImage}
            alt={`Foto laporan ${report.title}`}
            className={styles.thumb}
            buttonClassName={styles.thumbBtn}
          />
        )}
      </div>

      <div className={styles.cardFoot}>
        <dl className={styles.metaGrid}>
          <div className={styles.metaItem}>
            <dt className={styles.srOnly}>Lokasi</dt>
            <dd><MapPin size={13} aria-hidden /><span className={styles.ellipsis}>{report.location}</span></dd>
          </div>
          <div className={`${styles.metaItem} ${styles.metaEnd}`}>
            <dt className={styles.srOnly}>Tanggal kejadian</dt>
            <dd><CalendarDays size={13} aria-hidden />{formatReportDateShort(report.occurredAt)}</dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.srOnly}>Dibuat oleh</dt>
            <dd><UserRound size={13} aria-hidden /><span className={styles.ellipsis}>{author}</span></dd>
          </div>
          <div className={`${styles.metaItem} ${styles.metaEnd}`}>
            <dt className={styles.srOnly}>Visibilitas</dt>
            <dd><VisibilityIcon size={13} aria-hidden />{VISIBILITY_LABELS[report.visibility]}</dd>
          </div>
        </dl>

        {canSupport || report.supportCount > 0 ? (
          <div className={styles.cardAction}>
            {canSupport ? (
              <SupportButton
                reportId={Number(report.id)}
                initialSupported={report.supportedByMe ?? false}
                initialCount={report.supportCount}
              />
            ) : (
              <span className={styles.supportCount}>{report.supportCount} dukungan</span>
            )}
          </div>
        ) : null}
      </div>
    </article>
  );
}
