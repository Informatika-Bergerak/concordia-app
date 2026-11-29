"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ChevronRight, Search, UserRound, X } from "lucide-react";
import {
  clearSearchHistory,
  readSearchHistory,
  removeSearchHistoryTerm,
  saveSearchHistoryEntry,
  SEARCH_HISTORY_EVENT,
  type SearchHistoryEntry,
} from "@/lib/search/history";
import styles from "@/app/(user)/search/search.module.css";

/** Displays recent search items in a red-avatar list layout with quick remove controls. */
export function SearchHistory() {
  const [history, setHistory] = useState<SearchHistoryEntry[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const sync = () => {
      setHistory(readSearchHistory());
      setLoaded(true);
    };

    sync();
    window.addEventListener(SEARCH_HISTORY_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SEARCH_HISTORY_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function removeItem(term: string) {
    setHistory(removeSearchHistoryTerm(term));
  }

  function clearAll() {
    clearSearchHistory();
    setHistory([]);
  }

  return (
    <section className={styles.historySection} aria-labelledby="history-heading">
      <div className={styles.historyHeader}>
        <h2 id="history-heading" className={styles.landingHeading}>
          <span>Pencarian Terbaru</span>
          <ChevronRight size={19} strokeWidth={2.4} aria-hidden="true" />
        </h2>
        {history.length > 0 && (
          <button type="button" className={styles.clearButton} onClick={clearAll}>
            Hapus semua
          </button>
        )}
      </div>

      {!loaded ? (
        <div className={styles.historySkeleton} aria-hidden="true">
          <div className={styles.skeletonRow} />
          <div className={styles.skeletonRow} />
        </div>
      ) : history.length === 0 ? (
        <p className={styles.empty}>Belum ada riwayat pencarian.</p>
      ) : (
        <div className={styles.historyList}>
          {history.map((entry) => {
            const href = entry.href ?? `/search?q=${encodeURIComponent(entry.term)}`;
            const subtitle = entry.subtitle ?? "Pencarian terbaru";
            return (
              <div key={entry.term} className={styles.historyRow}>
                <Link
                  href={href}
                  className={styles.historyLink}
                  onClick={() => saveSearchHistoryEntry(entry)}
                >
                  <span className={styles.historyAvatar} aria-hidden="true">
                    {entry.kind === "person" ? (
                      <UserRound size={26} fill="currentColor" strokeWidth={1.6} />
                    ) : (
                      <Search size={19} strokeWidth={2.3} />
                    )}
                  </span>
                  <span className={styles.historyCopy}>
                    <strong>{entry.term}</strong>
                    <span>{subtitle}</span>
                  </span>
                </Link>
                <button
                  type="button"
                  className={styles.removeButton}
                  onClick={() => removeItem(entry.term)}
                  aria-label={`Hapus ${entry.term} dari riwayat`}
                >
                  <X size={20} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
