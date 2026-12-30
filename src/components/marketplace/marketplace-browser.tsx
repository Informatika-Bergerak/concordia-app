"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Filter, Plus, Search, ShoppingCart } from "lucide-react";
import { useRealtime } from "@/lib/realtime/use-realtime";
import { topics } from "@/lib/realtime/topics";
import { deleteListingAction, setListingActiveAction } from "@/modules/marketplace/actions";
import { CATEGORY_OPTIONS, CONDITION_OPTIONS, LISTING_PAGE_SIZE } from "@/modules/marketplace/constants";
import { buildListingSearch, hasActiveFilters, type ListingFilters } from "@/modules/marketplace/filters";
import { parseDigits } from "@/modules/marketplace/format";
import type { ListingSummary } from "@/modules/marketplace/types";
import type { ViewerRole } from "@/modules/report/rules";
import { ConfirmDialog } from "./confirm-dialog";
import { ListingCard } from "./listing-card";
import styles from "./marketplace.module.css";

type Props = {
  listings: ListingSummary[];
  ownListings: ListingSummary[];
  filters: ListingFilters;
  hasMore: boolean;
  viewerRole?: ViewerRole;
};

type ManageTarget = { kind: "hide" | "delete"; listing: ListingSummary };

export function MarketplaceBrowser({ listings, ownListings, filters, hasMore, viewerRole = "USER" }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const isAdmin = viewerRole === "ADMIN";
  // Isian yang belum diterapkan; alamat (filters dari server) tetap satu-satunya sumber kebenaran.
  const [query, setQuery] = useState(filters.q);
  const [category, setCategory] = useState(filters.category ?? "");
  const [condition, setCondition] = useState(filters.condition ?? "");
  const [min, setMin] = useState(filters.min?.toString() ?? "");
  const [max, setMax] = useState(filters.max?.toString() ?? "");
  const [showHidden, setShowHidden] = useState(filters.hidden);
  const [panelOpen, setPanelOpen] = useState(false);
  const [manageTarget, setManageTarget] = useState<ManageTarget | null>(null);
  const [manageError, setManageError] = useState<string | null>(null);

  // Tawaran baru/berubah diumumkan lewat WebSocket. Daftar TIDAK dimuat ulang otomatis (akan menggeser
  // kartu di bawah kursor); pengguna memuatnya lewat pil di atas daftar.
  const [hasUpdates, setHasUpdates] = useState(false);
  useRealtime([topics.marketplace], (event) => {
    if (event.type.startsWith("listing.")) setHasUpdates(true);
  });
  useEffect(() => setHasUpdates(false), [listings, ownListings]);
  useEffect(() => setShowHidden(filters.hidden), [filters.hidden]);

  const panelFilterCount =
    (filters.category ? 1 : 0) +
    (filters.condition ? 1 : 0) +
    (filters.min !== null ? 1 : 0) +
    (filters.max !== null ? 1 : 0) +
    (isAdmin && filters.hidden ? 1 : 0);
  const filtering = hasActiveFilters(filters);
  const hasDraftInput =
    query !== "" ||
    category !== "" ||
    condition !== "" ||
    min !== "" ||
    max !== "" ||
    (isAdmin && showHidden !== filters.hidden);

  function go(next: Partial<ListingFilters>) {
    const target = `/marketplace${buildListingSearch({ ...filters, limit: LISTING_PAGE_SIZE, ...next })}`;
    startTransition(() => router.push(target, { scroll: false }));
  }

  function applyPanel() {
    go({
      q: query,
      category: CATEGORY_OPTIONS.find((o) => o.value === category)?.value ?? null,
      condition: CONDITION_OPTIONS.find((o) => o.value === condition)?.value ?? null,
      min: parseDigits(min),
      max: parseDigits(max),
      hidden: isAdmin && showHidden,
    });
  }

  function resetAll() {
    setQuery("");
    setCategory("");
    setCondition("");
    setMin("");
    setMax("");
    setShowHidden(false);
    startTransition(() => router.push("/marketplace", { scroll: false }));
  }

  function restore(listing: ListingSummary) {
    setManageError(null);
    startTransition(async () => {
      const result = await setListingActiveAction({ listingId: listing.id, isActive: true });
      if (!result.ok) {
        setManageError(result.error);
        return;
      }
      router.refresh();
    });
  }

  function confirmManage() {
    if (!manageTarget) return;
    const target = manageTarget;
    setManageTarget(null);
    setManageError(null);
    startTransition(async () => {
      const result =
        target.kind === "hide"
          ? await setListingActiveAction({ listingId: target.listing.id, isActive: false })
          : await deleteListingAction({ listingId: target.listing.id });
      if (!result.ok) {
        setManageError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <>
      <div className={styles.page}>
        <form
          className={styles.searchBar}
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            go({ q: query });
          }}
        >
          <label className={styles.searchField}>
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Telusuri market place"
              aria-label="Telusuri market place"
              maxLength={100}
            />
          </label>
          <button type="submit" className={styles.iconBtn} aria-label="Cari">
            <Search size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.iconBtn}
            aria-label={panelFilterCount > 0 ? `Filter, ${panelFilterCount} aktif` : "Filter"}
            aria-expanded={panelOpen}
            aria-controls="marketplace-filter"
            onClick={() => setPanelOpen((open) => !open)}
          >
            <Filter size={16} aria-hidden="true" />
          </button>
        </form>

        {panelOpen && (
          <div id="marketplace-filter" className={styles.filterPanel}>
            {isAdmin && (
              <label className={`${styles.filterField} ${styles.filterStatusField}`}>
                <span>Status tawaran</span>
                <select
                  className={styles.select}
                  value={showHidden ? "hidden" : "active"}
                  onChange={(event) => setShowHidden(event.target.value === "hidden")}
                >
                  <option value="active">Aktif</option>
                  <option value="hidden">Disembunyikan</option>
                </select>
              </label>
            )}
            <label className={styles.filterField}>
              <span>Kondisi</span>
              <select className={styles.select} value={condition} onChange={(event) => setCondition(event.target.value as typeof condition)}>
                <option value="">Semua kondisi</option>
                {CONDITION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className={styles.filterField}>
              <span>Kategori</span>
              <select className={styles.select} value={category} onChange={(event) => setCategory(event.target.value as typeof category)}>
                <option value="">Semua</option>
                {CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className={styles.filterField}>
              <span>Harga minimum</span>
              <input className={styles.input} inputMode="numeric" placeholder="Rp. 0" value={min} onChange={(event) => setMin(event.target.value.replace(/\D/g, ""))} />
            </label>
            <label className={styles.filterField}>
              <span>Harga maksimum</span>
              <input className={styles.input} inputMode="numeric" placeholder="Tanpa batas" value={max} onChange={(event) => setMax(event.target.value.replace(/\D/g, ""))} />
            </label>
            <div className={styles.filterActions}>
              <button type="button" className={styles.linkBtn} onClick={resetAll} disabled={!filtering && !hasDraftInput}>
                Reset filter
              </button>
              <button type="button" className={styles.smallPrimaryBtn} onClick={applyPanel}>
                Terapkan
              </button>
            </div>
          </div>
        )}

        {hasUpdates && (
          <button type="button" className={styles.updatePill} onClick={() => startTransition(() => { router.refresh(); setHasUpdates(false); })}>
            Ada pembaruan tawaran · Tampilkan
          </button>
        )}

        {manageError && <p className={styles.error} role="alert">{manageError}</p>}

        {!isAdmin && (
          <section className={styles.listingSection} aria-labelledby="marketplace-mine">
            <h1 id="marketplace-mine" className={styles.sectionTitle}>
              Tawaran Anda <span className={styles.listingCount}>{ownListings.length}</span>
              {pending ? " …" : ""}
            </h1>
            {ownListings.length === 0 ? (
              <p className={styles.empty}>
                {filtering ? "Tidak ada tawaran Anda yang cocok dengan pencarian atau filter." : (
                  <>Belum ada tawaran. <Link href="/marketplace/baru" className={styles.linkBtn}>Buat tawaran pertama Anda</Link>.</>
                )}
              </p>
            ) : (
              <ul className={styles.grid}>
                {ownListings.map((item) => (
                  <li key={item.id}><ListingCard listing={item} disabled={pending} /></li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section className={styles.listingSection} aria-labelledby="marketplace-listings">
          {isAdmin ? (
            <h1 id="marketplace-listings" className={styles.sectionTitle} aria-live="polite">
              {filters.hidden ? `Tawaran Disembunyikan (${listings.length}${hasMore ? "+" : ""})` : filtering ? `Hasil penelusuran (${listings.length}${hasMore ? "+" : ""})` : "Rekomendasi Hari Ini"}
              {pending ? " …" : ""}
            </h1>
          ) : (
            <h2 id="marketplace-listings" className={styles.sectionTitle} aria-live="polite">
              {filtering ? `Hasil penelusuran (${listings.length}${hasMore ? "+" : ""})` : "Rekomendasi Hari Ini"}
              {pending ? " …" : ""}
            </h2>
          )}

          {listings.length === 0 ? (
            filtering ? (
              <p className={styles.empty}>
                {filters.hidden && !filters.q && !filters.category && !filters.condition && filters.min === null && filters.max === null
                  ? "Tidak ada tawaran yang disembunyikan admin."
                  : "Tidak ada penawaran yang cocok."} Ubah kata kunci atau filter,{" "}
                <button type="button" className={styles.linkBtn} onClick={resetAll}>tampilkan semua</button>.
              </p>
            ) : isAdmin ? (
              <p className={styles.empty}>Belum ada tawaran di Marketplace.</p>
            ) : (
              <p className={styles.empty}>Belum ada tawaran dari pengguna lain.</p>
            )
          ) : (
            <ul className={styles.grid}>
              {listings.map((item) => (
                <li key={item.id}>
                  <ListingCard
                    listing={item}
                    disabled={pending}
                    {...(isAdmin && {
                      ...(filters.hidden
                        ? { onRestore: () => restore(item) }
                        : { onHide: () => setManageTarget({ kind: "hide", listing: item }) }),
                      onDelete: () => setManageTarget({ kind: "delete", listing: item }),
                    })}
                  />
                </li>
              ))}
            </ul>
          )}

          {hasMore && (
            <div className={styles.loadMoreRow}>
              <button type="button" className={styles.smallSoftBtn} disabled={pending} onClick={() => go({ limit: filters.limit + LISTING_PAGE_SIZE })}>
                {pending ? "Memuat…" : "Muat lebih banyak"}
              </button>
            </div>
          )}
        </section>
      </div>

      {!isAdmin && (
        <div className={styles.fabDock}>
          <div className={styles.fabGroup}>
            <Link href="/marketplace/beli" className={styles.fab} aria-label="Menu beli">
              <ShoppingCart size={24} aria-hidden="true" />
            </Link>
            <Link href="/marketplace/jual" className={styles.fab} aria-label="Menu jual">
              <Plus size={26} aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      {manageTarget && (
        <ConfirmDialog
          title={manageTarget.kind === "hide" ? "Sembunyikan Tawaran?" : "Hapus Tawaran?"}
          description={
            manageTarget.kind === "hide"
              ? `Tawaran "${manageTarget.listing.title}" tidak akan tampil di daftar umum Marketplace.`
              : `Tawaran "${manageTarget.listing.title}" akan dihapus permanen.`
          }
          confirmLabel={manageTarget.kind === "hide" ? "Sembunyikan" : "Hapus"}
          onCancel={() => setManageTarget(null)}
          onConfirm={confirmManage}
        />
      )}
    </>
  );
}
