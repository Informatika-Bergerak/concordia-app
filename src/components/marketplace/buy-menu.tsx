"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bookmark, Clock, Filter, MessageCircle, Search, Tag } from "lucide-react";
import { useRealtimeRefresh } from "@/lib/realtime/use-realtime";
import { AVAILABILITY_LABELS } from "@/modules/marketplace/constants";
import { clearRecentViewsAction, removeRecentViewAction, setListingSavedAction } from "@/modules/marketplace/engagement-actions";
import type { ConversationSummary, OfferActivity, RecentItem, SavedItem } from "@/modules/marketplace/engagement-types";
import { formatDate, formatRelative, formatRupiah } from "@/modules/marketplace/format";
import { ConfirmDialog } from "./confirm-dialog";
import { ListingPhoto } from "./listing-photo";
import styles from "./marketplace.module.css";
import extra from "./seller.module.css";

type Tab = "activity" | "saved" | "offers" | "messages";

type Props = {
  offers: OfferActivity[];
  saved: SavedItem[];
  recent: RecentItem[];
  conversations: ConversationSummary[];
};

const TABS: { id: Tab; label: string; icon: typeof Clock }[] = [
  { id: "activity", label: "Aktivitas Terbaru", icon: Clock },
  { id: "saved", label: "Tersimpan", icon: Bookmark },
  { id: "offers", label: "Riwayat Tawaran", icon: Tag },
  { id: "messages", label: "Pesan", icon: MessageCircle },
];

export function BuyMenu({ offers, saved, recent, conversations }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Balasan penjual muncul langsung di tab Pesan beserta penanda belum dibaca.
  useRealtimeRefresh([], { includeUser: true, types: ["chat."] });
  const [tab, setTab] = useState<Tab>("activity");
  const [query, setQuery] = useState("");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const q = query.trim().toLowerCase();
  const unreadTotal = conversations.reduce((sum, item) => sum + item.unread, 0);

  const visibleOffers = useMemo(
    () => offers.filter((item) => (q === "" || item.title.toLowerCase().includes(q)) && (!onlyAvailable || item.availability !== "SOLD")),
    [offers, q, onlyAvailable],
  );
  const visibleSaved = useMemo(
    () => saved.filter((item) => (q === "" || item.title.toLowerCase().includes(q)) && (!onlyAvailable || item.availability !== "SOLD")),
    [saved, q, onlyAvailable],
  );
  const visibleRecent = useMemo(
    () => recent.filter((item) => (q === "" || item.title.toLowerCase().includes(q)) && (!onlyAvailable || item.availability !== "SOLD")),
    [recent, q, onlyAvailable],
  );
  const visibleConversations = useMemo(
    () => conversations.filter((item) => (q === "" || item.listing.title.toLowerCase().includes(q) || item.partnerName.toLowerCase().includes(q)) && (!onlyAvailable || item.listing.availability !== "SOLD")),
    [conversations, q, onlyAvailable],
  );

  function removeRecent(listingId: number) {
    setError(null);
    startTransition(async () => {
      const result = await removeRecentViewAction({ listingId });
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  function clearRecent() {
    setConfirmClear(false);
    setError(null);
    startTransition(async () => {
      const result = await clearRecentViewsAction();
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  function removeSaved(listingId: number) {
    setError(null);
    startTransition(async () => {
      const result = await setListingSavedAction({ listingId, saved: false });
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  const placeholder =
    tab === "saved"
      ? "Telusuri tawaran yang Anda simpan"
      : tab === "activity"
        ? "Telusuri aktivitas Anda"
        : tab === "messages"
          ? "Telusuri pesan Anda"
          : "Telusuri riwayat tawaran Anda";
  const heading =
    tab === "saved" ? "Tawaran Disimpan" : tab === "activity" ? "Terakhir Dilihat" : tab === "messages" ? "Pesan ke Penjual" : "Riwayat Tawaran";

  return (
    <div className={styles.page}>
      <div className={styles.buyLayout}>
        <div className={styles.buyHead}>
          <Link href="/marketplace" className={styles.backBtn} aria-label="Kembali ke marketplace">
            <ArrowLeft size={22} aria-hidden="true" />
          </Link>
          <h1>Menu Beli</h1>
        </div>

        <div className={styles.menuTabs} role="tablist" aria-label="Menu beli">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={tab === id}
              aria-controls="buy-panel"
              className={`${styles.menuTab} ${tab === id ? styles.menuTabActive : ""}`}
              onClick={() => setTab(id)}
            >
              <Icon size={20} aria-hidden="true" /> {label}
              {id === "messages" && unreadTotal > 0 && <span className={extra.unreadBadge} aria-label={`${unreadTotal} belum dibaca`}>{unreadTotal}</span>}
            </button>
          ))}
        </div>

        <div className={styles.buyContent} role="tabpanel" id="buy-panel" aria-labelledby={`tab-${tab}`}>
          <div className={styles.searchBar}>
            <label className={styles.searchField}>
              <Search size={18} aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={placeholder} aria-label={placeholder} />
            </label>
            <button type="button" className={styles.iconBtn} aria-label="Filter" aria-expanded={filterOpen} onClick={() => setFilterOpen((open) => !open)}>
              <Filter size={16} aria-hidden="true" />
            </button>
          </div>

          {filterOpen && (
            <label className={styles.check}>
              <input type="checkbox" checked={onlyAvailable} onChange={(event) => setOnlyAvailable(event.target.checked)} />
              Hanya yang masih tersedia
            </label>
          )}
          {error && <p className={styles.error} role="alert">{error}</p>}

          <div className={extra.headingRow}>
            <h2 className={styles.historyHeading}>{heading}</h2>
            {tab === "activity" && recent.length > 0 && (
              <button type="button" className={styles.textBtn} onClick={() => setConfirmClear(true)} disabled={pending}>
                Hapus semua riwayat
              </button>
            )}
          </div>

          {tab === "offers" &&
            (visibleOffers.length === 0 ? (
              <p className={styles.empty}>Belum ada tawaran harga yang Anda ajukan. Telusuri marketplace untuk mulai.</p>
            ) : (
              <ul className={styles.historyList}>
                {visibleOffers.map((item) => (
                  <li key={item.id} className={extra.sellerItem}>
                    <Link href={`/marketplace/pesan/${item.conversationId}`} className={extra.sellerItemMain}>
                      <ListingPhoto src={item.photoUrl} alt={`Foto ${item.title}`} className={styles.historyThumb} />
                      <div className={styles.historyBody}>
                        <p className={styles.historyTitle}>{item.title}</p>
                        <p className={extra.offerRow}>Tawaran Anda {formatRupiah(item.amount)}</p>
                        <p className={styles.historyMeta}>Harga penjual {formatRupiah(item.askingPrice)}</p>
                        <p className={styles.historyMeta}>Menawar Tanggal {formatDate(item.createdAt)} · {AVAILABILITY_LABELS[item.availability]}</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ))}

          {tab === "saved" &&
            (visibleSaved.length === 0 ? (
              <p className={styles.empty}>Belum ada tawaran tersimpan. Telusuri marketplace untuk mulai.</p>
            ) : (
              <ul className={styles.historyList}>
                {visibleSaved.map((item) => (
                  <li key={item.id} className={extra.sellerItem}>
                    <Link href={`/marketplace/${item.slug}`} className={extra.sellerItemMain}>
                      <ListingPhoto src={item.photoUrl} alt={`Foto ${item.title}`} className={styles.historyThumb} />
                      <div className={styles.historyBody}>
                        <p className={styles.historyTitle}>{item.title}</p>
                        <p className={styles.historyPrice}>{formatRupiah(item.price)}</p>
                        <p className={styles.historyMeta}>Disimpan Tanggal {formatDate(item.savedAt)}</p>
                        <p className={styles.historyMeta}>{AVAILABILITY_LABELS[item.availability]}</p>
                      </div>
                    </Link>
                    <button type="button" className={extra.removeBtn} onClick={() => removeSaved(item.id)} disabled={pending}>
                      Hapus dari tersimpan
                    </button>
                  </li>
                ))}
              </ul>
            ))}

          {tab === "activity" &&
            (visibleRecent.length === 0 ? (
              <p className={styles.empty}>
                {recent.length === 0 ? "Belum ada barang yang Anda lihat. Barang yang Anda buka akan muncul di sini." : "Tidak ada barang yang cocok."}
              </p>
            ) : (
              <ul className={styles.historyList}>
                {visibleRecent.map((item) => (
                  <li key={item.id} className={extra.sellerItem}>
                    <Link href={`/marketplace/${item.slug}`} className={extra.sellerItemMain}>
                      <ListingPhoto src={item.photoUrl} alt={`Foto ${item.title}`} className={styles.historyThumb} />
                      <div className={styles.historyBody}>
                        <p className={styles.historyTitle}>{item.title}</p>
                        <p className={styles.historyPrice}>{formatRupiah(item.price)}</p>
                        <p className={styles.historyMeta}>Dilihat {formatRelative(item.viewedAt)}</p>
                        <p className={styles.historyMeta}>{AVAILABILITY_LABELS[item.availability]}</p>
                      </div>
                    </Link>
                    <button type="button" className={extra.removeBtn} onClick={() => removeRecent(item.id)} disabled={pending}>
                      Hapus dari riwayat
                    </button>
                  </li>
                ))}
              </ul>
            ))}

          {tab === "messages" &&
            (visibleConversations.length === 0 ? (
              <p className={styles.empty}>Belum ada percakapan dengan penjual. Buka sebuah tawaran lalu pilih Kirim Pesan.</p>
            ) : (
              <ul className={styles.historyList}>
                {visibleConversations.map((item) => (
                  <li key={item.id}>
                    <Link href={`/marketplace/pesan/${item.id}`} className={extra.convItem}>
                      <ListingPhoto src={item.listing.photoUrl} alt={`Foto ${item.listing.title}`} className={styles.historyThumb} />
                      <div className={extra.convBody}>
                        <p className={extra.convName}>{item.partnerName} · {item.listing.title}</p>
                        <p>{item.lastMessage}</p>
                      </div>
                      <div className={extra.convEnd}>
                        <span>{formatRelative(item.lastMessageAt)}</span>
                        {item.unread > 0 && <span className={extra.unreadBadge} aria-label={`${item.unread} belum dibaca`}>{item.unread}</span>}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      </div>
      {confirmClear && (
        <ConfirmDialog
          title="Hapus Semua Riwayat ?"
          description="Seluruh riwayat barang yang pernah Anda lihat akan dihapus. Tindakan ini tidak dapat dibatalkan."
          confirmLabel="Hapus Semua"
          onCancel={() => setConfirmClear(false)}
          onConfirm={clearRecent}
        />
      )}
    </div>
  );
}
