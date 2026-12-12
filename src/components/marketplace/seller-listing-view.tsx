"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Trash2, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import {
  deleteListingAction,
  setListingActiveAction,
  setListingAvailabilityAction,
} from "@/modules/marketplace/actions";
import { useRealtimeRefresh } from "@/lib/realtime/use-realtime";
import { topics } from "@/lib/realtime/topics";
import { AVAILABILITY_LABELS, MAX_COMMENT_LENGTH } from "@/modules/marketplace/constants";
import { addCommentAction, deleteCommentAction } from "@/modules/marketplace/engagement-actions";
import { setConversationArchivedAction } from "@/modules/marketplace/chat-actions";
import type { CommentItem, ConversationSummary } from "@/modules/marketplace/engagement-types";
import { formatDate, formatRelative, formatRupiah } from "@/modules/marketplace/format";
import type { InsightStats, SellerListing } from "@/modules/marketplace/seller-types";
import { ConfirmDialog } from "./confirm-dialog";
import { ListingPhoto } from "./listing-photo";
import { InsightPanel } from "./seller-stats";
import base from "./marketplace.module.css";
import styles from "./seller.module.css";

type Tab = "comments" | "messages" | "insight";

type Props = {
  listing: SellerListing;
  comments: CommentItem[];
  conversations: ConversationSummary[];
  insight: InsightStats;
};

const TABS: { id: Tab; label: string }[] = [
  { id: "comments", label: "Komentar" },
  { id: "messages", label: "Pesan" },
  { id: "insight", label: "Insight" },
];

export function SellerListingView({ listing, comments, conversations, insight }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Komentar, pesan, dan simpanan baru muncul langsung di tab Komentar, Pesan, dan Insight.
  useRealtimeRefresh([topics.listing(listing.slug)], { includeUser: true, types: ["listing.", "comment.", "chat."] });
  const [tab, setTab] = useState<Tab>("comments");
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [replyText, setReplyText] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  async function shareListing() {
    setMenuOpen(false);
    const url = `${window.location.origin}/marketplace/${listing.slug}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: listing.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setNotice("Tautan tawaran disalin.");
    } catch {
      // Dibatalkan oleh pengguna.
    }
  }

  async function copyListing() {
    setMenuOpen(false);
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/marketplace/${listing.slug}`);
      setNotice("Tautan tawaran disalin.");
    } catch {
      setNotice("Tidak dapat menyalin tautan.");
    }
  }

  // Menjalankan aksi penjual; hasil gagal ditampilkan, hasil berhasil memuat ulang data halaman.
  function run(task: () => Promise<{ ok: boolean; error?: string }>, onDone?: () => void) {
    setNotice(null);
    startTransition(async () => {
      const result = await task();
      if (!result.ok) {
        setNotice(result.error ?? "Terjadi kesalahan, coba lagi.");
        return;
      }
      if (onDone) onDone();
      else router.refresh();
    });
  }

  const toggleActive = () => run(() => setListingActiveAction({ listingId: listing.id, isActive: !listing.active }));

  const toggleSold = () =>
    run(() =>
      setListingAvailabilityAction({ listingId: listing.id, availability: listing.availability === "SOLD" ? "AVAILABLE" : "SOLD" }),
    );

  function confirmDelete() {
    setConfirmOpen(false);
    run(() => deleteListingAction({ listingId: listing.id }), () => {
      router.push("/marketplace/jual");
      router.refresh();
    });
  }

  function submitReply(parentId: number) {
    const text = replyText.trim();
    if (text === "") return;
    run(() => addCommentAction({ listingId: listing.id, parentId, text }), () => {
      setReplyText("");
      setReplyTo(null);
      router.refresh();
    });
  }

  const removeComment = (commentId: number) => run(() => deleteCommentAction({ commentId }));
  const visibleConversations = conversations.filter((conversation) => conversation.archived === showArchived);

  function toggleConversationArchive(conversation: ConversationSummary) {
    run(() => setConversationArchivedAction({ conversationId: conversation.id, archived: !conversation.archived }));
  }

  return (
    <div className={`${base.page} ${styles.sellerPage}`}>
      <section className={styles.sellerCard} aria-labelledby="seller-card-title">
        <div className={styles.cardHead}>
          <h1 id="seller-card-title">Penawaran Anda</h1>
          <Link href="/marketplace/jual" className={styles.closeLink} aria-label="Tutup">
            <X size={22} aria-hidden="true" />
          </Link>
        </div>

        {listing.hiddenByAdmin && !listing.active && (
          <p className={base.banner} role="status">
            Tawaran ini disembunyikan oleh admin dan tidak tampil di Marketplace. Hubungi admin bila Anda merasa ini keliru.
          </p>
        )}

        <div className={styles.summary}>
          <ListingPhoto src={listing.photoUrl} alt={`Foto ${listing.title}`} className={styles.summaryThumb} />
          <div className={styles.summaryBody}>
            <p className={styles.summaryTitle}>{listing.title}</p>
            <p className={styles.summaryPrice}>{formatRupiah(listing.price)}</p>
            <p className={styles.summaryMeta}>Ditawarkan Tanggal {formatDate(listing.postedAt)}</p>
            <p className={styles.summaryMeta}>{AVAILABILITY_LABELS[listing.availability]}</p>
            <div className={styles.statusRow}>
              <button type="button" className={listing.active ? styles.dangerTag : styles.activateTag} onClick={toggleActive} disabled={pending || (listing.hiddenByAdmin && !listing.active)} aria-pressed={!listing.active}>
                {listing.active ? "Non - Aktifkan Produk" : "Aktifkan Produk"}
              </button>
              <button type="button" className={styles.availBtn} onClick={toggleSold} disabled={pending}>
                {listing.availability === "SOLD" ? "Tandai Tersedia" : "Tandai Terjual"}
              </button>
            </div>
          </div>
        </div>

        <div className={styles.actionRow} ref={menuRef}>
          <Link href={`/marketplace/${listing.slug}/edit`} className={styles.actionBtn}>
            <Pencil size={16} aria-hidden="true" /> Edit Tawaran
          </Link>
          <button type="button" className={styles.actionBtn} onClick={() => setConfirmOpen(true)} disabled={pending}>
            <Trash2 size={16} aria-hidden="true" /> Hapus Tawaran
          </button>
          <button type="button" className={styles.actionBtn} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
            <MoreHorizontal size={16} aria-hidden="true" /> Lainnya
          </button>
          {menuOpen && (
            <div className={styles.menuPop} role="menu">
              <Link href={`/marketplace/${listing.slug}`} role="menuitem" onClick={() => setMenuOpen(false)}>Lihat Tawaran</Link>
              <button type="button" role="menuitem" onClick={shareListing}>Bagikan Tawaran</button>
              <button type="button" role="menuitem" onClick={copyListing}>Salin Tawaran</button>
            </div>
          )}
        </div>

        {notice && <p className={base.note} role="status">{notice}</p>}

        <div className={styles.tabBar} role="tablist" aria-label="Detail tawaran">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`own-tab-${id}`}
              aria-selected={tab === id}
              aria-controls="own-panel"
              className={`${styles.tabBtn} ${tab === id ? styles.tabBtnActive : ""}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          className={`${styles.tabPanel} ${tab === "comments" || tab === "messages" ? styles.tabPanelScrollable : ""}`}
          role="tabpanel"
          id="own-panel"
          aria-labelledby={`own-tab-${tab}`}
        >
          {tab === "comments" && (
            comments.length === 0 ? (
              <p className={base.empty}>Belum ada komentar.</p>
            ) : (
              comments.map((comment) => (
                <div key={comment.id} className={styles.commentItem}>
                  <Avatar name={comment.authorName} src={comment.authorPhoto} size={40} />
                  <div className={styles.commentBody}>
                    <p><span className={styles.commentName}>{comment.authorName}</span> <span className={styles.commentAgo}>{formatRelative(comment.createdAt)}</span></p>
                    <p>{comment.text}</p>
                    {comment.replies.map((reply) => (
                      <div key={reply.id} className={styles.replyText}>
                        <span className={styles.commentAgo}>↳ Di balas</span>
                        <p><strong>Anda</strong> {reply.text}</p>
                        <span className={styles.commentAgo}>{formatRelative(reply.createdAt)}</span>{" "}
                        <button type="button" className={base.textBtn} onClick={() => removeComment(reply.id)} disabled={pending}>Hapus</button>
                      </div>
                    ))}
                    {replyTo === comment.id ? (
                      <div className={styles.replyBox}>
                        <input className={base.input} value={replyText} maxLength={MAX_COMMENT_LENGTH} onChange={(event) => setReplyText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") submitReply(comment.id); }} placeholder="Tulis balasan" aria-label={`Balas ${comment.authorName}`} autoFocus />
                        <button type="button" className={base.smallPrimaryBtn} onClick={() => submitReply(comment.id)} disabled={pending || replyText.trim() === ""}>Kirim</button>
                      </div>
                    ) : (
                      <span>
                        <button type="button" className={styles.replyBtn} onClick={() => { setReplyTo(comment.id); setReplyText(""); }}>Balas</button>{" "}
                        <button type="button" className={base.textBtn} onClick={() => removeComment(comment.id)} disabled={pending}>Hapus</button>
                      </span>
                    )}
                  </div>
                </div>
              ))
            )
          )}

          {tab === "messages" && (
            <>
              <div className={styles.archiveTabs} role="group" aria-label="Filter percakapan">
                <button type="button" className={!showArchived ? styles.archiveTabActive : styles.archiveTab} aria-pressed={!showArchived} onClick={() => setShowArchived(false)}>
                  Kotak Masuk
                </button>
                <button type="button" className={showArchived ? styles.archiveTabActive : styles.archiveTab} aria-pressed={showArchived} onClick={() => setShowArchived(true)}>
                  Diarsipkan
                </button>
              </div>
              {visibleConversations.length === 0 ? (
                <p className={base.empty}>{showArchived ? "Belum ada percakapan yang diarsipkan." : "Belum ada pesan."}</p>
              ) : (
                visibleConversations.map((conversation) => (
                  <div key={conversation.id} className={styles.conversationRow}>
                    <Link href={`/marketplace/pesan/${conversation.id}`} className={styles.convItem}>
                      <Avatar name={conversation.partnerName} src={conversation.partnerPhoto} size={40} />
                      <div className={styles.convBody}>
                        <p className={styles.convName}>{conversation.partnerName}</p>
                        <p>{conversation.lastMessage}</p>
                      </div>
                      <div className={styles.convEnd}>
                        <span>{formatRelative(conversation.lastMessageAt)}</span>
                        {conversation.unread > 0 && <span className={styles.unreadBadge} aria-label={`${conversation.unread} belum dibaca`}>{conversation.unread}</span>}
                      </div>
                    </Link>
                    <button
                      type="button"
                      className={styles.archiveAction}
                      onClick={() => toggleConversationArchive(conversation)}
                      disabled={pending}
                      aria-label={`${conversation.archived ? "Pulihkan" : "Arsipkan"} percakapan dengan ${conversation.partnerName}`}
                      title={conversation.archived ? "Pulihkan ke kotak masuk" : "Arsipkan percakapan"}
                    >
                      {conversation.archived ? <ArchiveRestore size={16} aria-hidden="true" /> : <Archive size={16} aria-hidden="true" />}
                    </button>
                  </div>
                ))
              )}
            </>
          )}

          {tab === "insight" && <InsightPanel data={insight} detailed />}
        </div>
      </section>

      {confirmOpen && (
        <ConfirmDialog
          title="Hapus Tawaran Anda ?"
          description="Anda yakin ingin menghapus tawaran ini ?"
          confirmLabel="Hapus"
          onCancel={() => setConfirmOpen(false)}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  );
}
