"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Filter, Plus, Search, ShoppingCart } from "lucide-react";
import { useRealtime } from "@/lib/realtime/use-realtime";
import { topics } from "@/lib/realtime/topics";
import { CATEGORY_OPTIONS, CONDITION_OPTIONS, LISTING_PAGE_SIZE } from "@/modules/marketplace/constants";
import { buildListingSearch, hasActiveFilters, type ListingFilters } from "@/modules/marketplace/filters";
import { parseDigits } from "@/modules/marketplace/format";
import type { ListingSummary } from "@/modules/marketplace/types";
import { ListingCard } from "./listing-card";
import styles from "./marketplace.module.css";

type Props = {
  listings: ListingSummary[];
  filters: ListingFilters;
  hasMore: boolean;
};

export function MarketplaceBrowser({ listings, filters, hasMore }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Isian yang belum diterapkan; alamat (filters dari server) tetap satu-satunya sumber kebenaran.
  const [query, setQuery] = useState(filters.q);
  const [condition, setCondition] = useState(filters.condition ?? "");
  const [min, setMin] = useState(filters.min?.toString() ?? "");
  const [max, setMax] = useState(filters.max?.toString() ?? "");
  const [panelOpen, setPanelOpen] = useState(false);

  // Tawaran baru/berubah diumumkan lewat WebSocket. Daftar TIDAK dimuat ulang otomatis (akan menggeser
  // kartu di bawah kursor); pengguna memuatnya lewat pil di atas daftar.
  const [hasUpdates, setHasUpdates] = useState(false);
  useRealtime([topics.marketplace], (event) => {
    if (event.type.startsWith("listing.")) setHasUpdates(true);
  });
  useEffect(() => setHasUpdates(false), [listings]);

  const panelFilterCount = (filters.condition ? 1 : 0) + (filters.min !== null ? 1 : 0) + (filters.max !== null ? 1 : 0);
  const filtering = hasActiveFilters(filters);

  function go(next: Partial<ListingFilters>) {
    const target = `/marketplace${buildListingSearch({ ...filters, limit: LISTING_PAGE_SIZE, ...next })}`;
    startTransition(() => router.push(target, { scroll: false }));
  }

  function applyPanel() {
    go({
      q: query,
      condition: CONDITION_OPTIONS.find((o) => o.value === condition)?.value ?? null,
      min: parseDigits(min),
      max: parseDigits(max),
    });
  }

  function resetAll() {
    setQuery("");
    setCondition("");
    setMin("");
    setMax("");
    startTransition(() => router.push("/marketplace", { scroll: false }));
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

        <div className={styles.chipRow} role="group" aria-label="Kategori">
          <button type="button" className={`${styles.chip} ${filters.category === null ? styles.chipActive : ""}`} aria-pressed={filters.category === null} onClick={() => go({ category: null })}>
            Semua
          </button>
          {CATEGORY_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`${styles.chip} ${filters.category === option.value ? styles.chipActive : ""}`}
              aria-pressed={filters.category === option.value}
              onClick={() => go({ category: filters.category === option.value ? null : option.value })}
            >
              {option.label}
            </button>
          ))}
        </div>

        {panelOpen && (
          <div id="marketplace-filter" className={styles.filterPanel}>
            <label className={styles.filterField}>
              <span>Kondisi</span>
              <select className={styles.select} value={condition} onChange={(event) => setCondition(event.target.value as typeof condition)}>
                <option value="">Semua kondisi</option>
                {CONDITION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <span />
            <label className={styles.filterField}>
              <span>Harga minimum</span>
              <input className={styles.input} inputMode="numeric" placeholder="Rp. 0" value={min} onChange={(event) => setMin(event.target.value.replace(/\D/g, ""))} />
            </label>
            <label className={styles.filterField}>
              <span>Harga maksimum</span>
              <input className={styles.input} inputMode="numeric" placeholder="Tanpa batas" value={max} onChange={(event) => setMax(event.target.value.replace(/\D/g, ""))} />
            </label>
            <div className={styles.filterActions}>
              <button type="button" className={styles.linkBtn} onClick={resetAll} disabled={!filtering}>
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

        <h1 className={styles.sectionTitle} aria-live="polite">
          {filtering ? `Hasil penelusuran (${listings.length}${hasMore ? "+" : ""})` : "Rekomendasi Hari Ini"}
          {pending ? " …" : ""}
        </h1>

        {listings.length === 0 ? (
          filtering ? (
            <p className={styles.empty}>
              Tidak ada penawaran yang cocok. Ubah kata kunci atau filter,{" "}
              <button type="button" className={styles.linkBtn} onClick={resetAll}>tampilkan semua</button>.
            </p>
          ) : (
            <p className={styles.empty}>
              Belum ada tawaran di Marketplace. <Link href="/marketplace/baru" className={styles.linkBtn}>Jadilah yang pertama menjual</Link>.
            </p>
          )
        ) : (
          <ul className={styles.grid}>
            {listings.map((item) => (
              <li key={item.id}>
                <ListingCard listing={item} />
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
      </div>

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
    </>
  );
}
