import Link from "next/link";
import { Eye, EyeOff, Trash2 } from "lucide-react";
import { AVAILABILITY_LABELS } from "@/modules/marketplace/constants";
import { formatRupiah } from "@/modules/marketplace/format";
import type { ListingSummary } from "@/modules/marketplace/types";
import { ListingPhoto } from "./listing-photo";
import styles from "./marketplace.module.css";

type Props = {
  listing: ListingSummary;
  onHide?: () => void;
  onRestore?: () => void;
  onDelete?: () => void;
  disabled?: boolean;
};

export function ListingCard({ listing, onHide, onRestore, onDelete, disabled }: Props) {
  const cardClass = listing.isOwn ? `${styles.card} ${styles.cardOwn}` : styles.card;
  const content = (
    <>
      <div className={styles.cardMedia}>
        <ListingPhoto src={listing.photoUrl} alt={`Foto ${listing.title}`} className={styles.cardPhoto} />
        {listing.availability === "SOLD" && <span className={styles.badge}>{AVAILABILITY_LABELS.SOLD}</span>}
        {listing.isOwn && <span className={styles.ownBadge}>Tawaran Anda</span>}
        {listing.hiddenByAdmin && <span className={styles.badge}>Disembunyikan</span>}
      </div>
      <div className={styles.cardBody}>
        <p className={styles.cardPrice}>{formatRupiah(listing.price)}</p>
        <p className={styles.cardTitle}>{listing.title}</p>
        <p className={styles.cardLocation}>{listing.location}</p>
      </div>
    </>
  );

  if (!onHide && !onRestore && !onDelete) {
    return (
      <Link href={`/marketplace/${listing.slug}`} className={cardClass}>
        {content}
      </Link>
    );
  }

  return (
    <div className={cardClass}>
      <Link href={`/marketplace/${listing.slug}`} className={styles.cardLink}>
        {content}
      </Link>
      <div className={styles.cardManage}>
        {onHide && (
          <button type="button" className={styles.cardManageBtn} onClick={onHide} disabled={disabled}>
            <EyeOff size={14} aria-hidden="true" /> <span>Sembunyikan</span>
          </button>
        )}
        {onRestore && (
          <button type="button" className={`${styles.cardManageBtn} ${styles.cardManageOk}`} onClick={onRestore} disabled={disabled}>
            <Eye size={14} aria-hidden="true" /> <span>Tampilkan</span>
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            className={`${styles.cardManageBtn} ${styles.cardManageDanger} ${styles.cardManageIcon}`}
            onClick={onDelete}
            disabled={disabled}
            aria-label={`Hapus tawaran ${listing.title}`}
          >
            <Trash2 size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
