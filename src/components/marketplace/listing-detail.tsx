"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bookmark, Eye, EyeOff, MessageCircle, Pencil, Settings2, Share2, Tag, Trash2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { useRealtimeRefresh } from "@/lib/realtime/use-realtime";
import { topics } from "@/lib/realtime/topics";
import { deleteListingAction, setListingActiveAction } from "@/modules/marketplace/actions";
import { AVAILABILITY_LABELS, MAX_COMMENT_LENGTH } from "@/modules/marketplace/constants";
import { addCommentAction, deleteCommentAction, setListingSavedAction } from "@/modules/marketplace/engagement-actions";
import type { CommentItem } from "@/modules/marketplace/engagement-types";
import { formatRelative, formatRupiah } from "@/modules/marketplace/format";
import type { ListingDetail } from "@/modules/marketplace/types";
import type { ViewerRole } from "@/modules/report/rules";
import { ConfirmDialog } from "./confirm-dialog";
import { MessageSheet } from "./message-sheet";
import { OfferSheet } from "./offer-sheet";
import { PhotoGallery } from "./photo-gallery";
import styles from "./marketplace.module.css";
import extra from "./seller.module.css";

type Props = {
  listing: ListingDetail;
  isOwner: boolean;
  isActive: boolean;
  saved: boolean;
  comments: CommentItem[];
  /** Percakapan yang sudah ada dengan penjual; bila ada, "Kirim Pesan" membukanya. */
  conversationId: number | null;
  viewerRole?: ViewerRole;
};

export function ListingDetailView({
  listing,
  isOwner,
  isActive,
  saved: initialSaved,
  comments,
  conversationId,
  viewerRole = "USER",
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [offerOpen, setOfferOpen] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  // Komentar baru dan perubahan harga/ketersediaan dari penjual tampil langsung bagi semua yang membuka tawaran ini.
  useRealtimeRefresh([topics.listing(listing.slug)], { types: ["listing.", "comment."] });
  const [saved, setSaved] = useState(initialSaved);
  const [commentText, setCommentText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);

  const isAdmin = viewerRole === "ADMIN";
  const sold = listing.availability === "SOLD";

  async function handleShare() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: listing.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setNotice("Tautan disalin.");
    } catch {
      // Pengguna membatalkan berbagi; tidak perlu pesan.
    }
  }

  function toggleSaved() {
    const next = !saved;
    setSaved(next); // optimistis; dikembalikan bila server menolak
    startTransition(async () => {
      const result = await setListingSavedAction({ listingId: listing.id, saved: next });
      if (!result.ok) {
        setSaved(!next);
        setNotice(result.error);
      }
    });
  }

  function submitComment() {
    const text = commentText.trim();
    if (text === "") return;
    setCommentError(null);
    startTransition(async () => {
      const result = await addCommentAction({ listingId: listing.id, text });
      if (!result.ok) {
        setCommentError(result.error);
        return;
      }
      setCommentText("");
      router.refresh();
    });
  }

  function removeComment(commentId: number) {
    startTransition(async () => {
      const result = await deleteCommentAction({ commentId });
      if (!result.ok) setCommentError(result.error);
      else router.refresh();
    });
  }

  function toggleVisibility() {
    setNotice(null);
    startTransition(async () => {
      const result = await setListingActiveAction({ listingId: listing.id, isActive: !isActive });
      if (!result.ok) {
        setNotice(result.error);
        return;
      }
      setNotice(result.isActive ? "Tawaran ditampilkan kembali." : "Tawaran disembunyikan.");
      router.refresh();
    });
  }

  function confirmDeleteListing() {
    setConfirmDeleteOpen(false);
    setNotice(null);
    startTransition(async () => {
      const result = await deleteListingAction({ listingId: listing.id });
      if (!result.ok) {
        setNotice(result.error);
        return;
      }
      router.push("/marketplace");
      router.refresh();
    });
  }

  return (
    <div className={styles.page}>
      <Link href="/marketplace" className={styles.backLink}>
        <ArrowLeft size={20} aria-hidden="true" /> Marketplace
      </Link>

      {isOwner && !isActive && (
        <p className={styles.banner} role="status">
          Tawaran ini dinonaktifkan dan hanya terlihat oleh Anda. <Link href={`/marketplace/jual/${listing.slug}`} className={styles.linkBtn}>Aktifkan di Menu Jual</Link>
        </p>
      )}

      {isAdmin && !isActive && (
        <p className={styles.banner} role="status">
          Tawaran ini sedang disembunyikan dan tidak tampil di daftar umum Marketplace.
        </p>
      )}

      <div className={styles.detail}>
        <div className={styles.detailMedia}>
          <PhotoGallery photos={listing.photos} title={listing.title} />
        </div>

        <div className={styles.detailInfo}>
          <div>
            <h1 className={styles.detailTitle}>{listing.title}</h1>
            <p className={styles.detailPrice}>{formatRupiah(listing.price)}</p>
            <p className={styles.detailMeta}>
              {listing.location} · {AVAILABILITY_LABELS[listing.availability]} · Diposting {formatRelative(listing.postedAt)}
            </p>
          </div>

          <section className={styles.block} aria-labelledby="deskripsi">
            <h2 id="deskripsi">Deskripsi</h2>
            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{listing.description}</p>
          </section>

          <div className={styles.actions}>
            {isAdmin ? (
              <>
                <button type="button" className={styles.manageSecondaryBtn} onClick={toggleVisibility} disabled={pending} aria-pressed={!isActive}>
                  {isActive ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  {isActive ? "Sembunyikan" : "Tampilkan"}
                </button>
                <button type="button" className={styles.primaryBtn} onClick={() => setConfirmDeleteOpen(true)} disabled={pending}>
                  <Trash2 size={18} aria-hidden="true" /> Hapus Tawaran
                </button>
              </>
            ) : isOwner ? (
              <>
                <Link href={`/marketplace/jual/${listing.slug}`} className={styles.primaryBtn}>
                  <Settings2 size={18} aria-hidden="true" /> Kelola Tawaran
                </Link>
                <Link href={`/marketplace/${listing.slug}/edit`} className={styles.squareBtn} aria-label="Edit tawaran">
                  <Pencil size={20} aria-hidden="true" />
                </Link>
              </>
            ) : (
              <>
                {conversationId ? (
                  <Link href={`/marketplace/pesan/${conversationId}`} className={styles.primaryBtn}>
                    <MessageCircle size={18} aria-hidden="true" /> Buka Percakapan
                  </Link>
                ) : sold ? (
                  <button type="button" className={styles.primaryBtn} disabled>
                    Barang Terjual
                  </button>
                ) : (
                  <button type="button" className={styles.primaryBtn} onClick={() => setMessageOpen(true)}>
                    <MessageCircle size={18} aria-hidden="true" /> Kirim Pesan
                  </button>
                )}
                <button type="button" className={styles.squareBtn} onClick={() => setOfferOpen(true)} aria-label="Tawar harga" disabled={sold}>
                  <Tag size={20} aria-hidden="true" />
                </button>
              </>
            )}
            <button type="button" className={styles.squareBtn} onClick={handleShare} aria-label="Bagikan">
              <Share2 size={20} aria-hidden="true" />
            </button>
            {!isAdmin && !isOwner && (
              <button
                type="button"
                className={`${styles.squareBtn} ${saved ? extra.squareBtnActive : ""}`}
                onClick={toggleSaved}
                disabled={pending}
                aria-label={saved ? "Hapus dari tersimpan" : "Simpan"}
                aria-pressed={saved}
              >
                <Bookmark size={20} aria-hidden="true" fill={saved ? "currentColor" : "none"} />
              </button>
            )}
          </div>
          {notice && <p className={styles.note} role="status">{notice}</p>}

          <section className={styles.block} aria-labelledby="penjual">
            <h2 id="penjual">Penjual</h2>
            <div className={styles.sellerRow}>
              <Avatar name={listing.seller.name} src={listing.seller.photo} size={40} />
              <div className={styles.sellerText}>
                <p className={styles.sellerName}>{listing.seller.name}</p>
                {listing.seller.major && <p className={styles.sellerMajor}>{listing.seller.major}</p>}
              </div>
            </div>

            <h3>Detail</h3>
            <dl className={styles.specList}>
              {listing.details.map((item) => (
                <div key={item.label} className={styles.specRow}><dt>{item.label}</dt><dd>{item.value}</dd></div>
              ))}
              <div className={styles.specRow}>
                <dt>Preferensi Penjualan</dt>
                <dd>{[listing.allowCod && "Pertemuan Publik (COD)", listing.allowShipping && "Pengantaran (Ekspedisi)"].filter(Boolean).join(", ")}</dd>
              </div>
            </dl>
          </section>

          <section className={styles.block} aria-labelledby="diskusi">
            <h2 id="diskusi">Komentar dan Diskusi</h2>
            {!isAdmin && (
              <div className={styles.commentRow}>
                <input
                  className={styles.input}
                  placeholder="Apa ini masih ada?"
                  value={commentText}
                  maxLength={MAX_COMMENT_LENGTH}
                  onChange={(event) => setCommentText(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Enter") submitComment(); }}
                  aria-label="Tulis komentar"
                />
                <button type="button" className={styles.smallPrimaryBtn} onClick={submitComment} disabled={pending || commentText.trim() === ""}>Kirim</button>
              </div>
            )}
            {commentError && <p className={styles.error} role="alert">{commentError}</p>}
            {comments.length === 0 ? (
              <p className={styles.note}>
                {isAdmin ? "Belum ada komentar." : "Belum ada komentar. Tanyakan sesuatu kepada penjual."}
              </p>
            ) : (
              <ul className={styles.commentList}>
                {comments.map((comment) => (
                  <li key={comment.id} className={styles.threadItem}>
                    <div className={styles.threadHead}>
                      <strong>{comment.isOwn ? "Anda" : comment.authorName}</strong>
                      {comment.isSeller && <span className={styles.sellerTag}>Penjual</span>}
                      <span className={styles.threadAgo}>{formatRelative(comment.createdAt)}</span>
                    </div>
                    <p className={styles.threadText}>{comment.text}</p>
                    {(comment.isOwn || isOwner) && (
                      <button type="button" className={styles.textBtn} onClick={() => removeComment(comment.id)} disabled={pending}>Hapus</button>
                    )}
                    {comment.replies.length > 0 && (
                      <ul className={styles.threadReplies}>
                        {comment.replies.map((reply) => (
                          <li key={reply.id} className={styles.threadItem}>
                            <div className={styles.threadHead}>
                              <strong>{reply.isOwn ? "Anda" : reply.authorName}</strong>
                              {reply.isSeller && <span className={styles.sellerTag}>Penjual</span>}
                              <span className={styles.threadAgo}>{formatRelative(reply.createdAt)}</span>
                            </div>
                            <p className={styles.threadText}>{reply.text}</p>
                            {(reply.isOwn || isOwner) && (
                              <button type="button" className={styles.textBtn} onClick={() => removeComment(reply.id)} disabled={pending}>Hapus</button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {!isAdmin && messageOpen && (
        <MessageSheet
          target={{ listingId: listing.id, title: listing.title, price: listing.price, photoUrl: listing.photoUrl, sellerName: listing.seller.name }}
          onClose={() => setMessageOpen(false)}
        />
      )}

      {!isAdmin && offerOpen && (
        <OfferSheet
          target={{ listingId: listing.id, title: listing.title, price: listing.price, location: listing.location, photoUrl: listing.photoUrl }}
          onClose={() => setOfferOpen(false)}
        />
      )}

      {isAdmin && confirmDeleteOpen && (
        <ConfirmDialog
          title="Hapus Tawaran?"
          description={`Tawaran "${listing.title}" akan dihapus permanen beserta seluruh foto, komentar, dan percakapannya.`}
          confirmLabel="Hapus"
          onCancel={() => setConfirmDeleteOpen(false)}
          onConfirm={confirmDeleteListing}
        />
      )}
    </div>
  );
}
