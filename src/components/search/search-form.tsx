"use client";

import { useState, useEffect, useRef, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { saveSearchHistoryTerm } from "@/lib/search/history";
import styles from "@/app/(user)/search/search.module.css";

type SearchFormProps = {
  initialQuery: string;
  activeTab?: string;
};

/** Search bar matching the Concordia mobile mockup with external circular submit button and desktop scaling. */
export function SearchForm({ initialQuery, activeTab = "all" }: SearchFormProps) {
  const [query, setQuery] = useState(initialQuery);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    function handleGlobalKeyDown(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    }

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  function navigateWithQuery(trimmed: string) {
    const params = new URLSearchParams({ q: trimmed });
    if (activeTab && activeTab !== "all") {
      params.set("tab", activeTab);
    }
    startTransition(() => {
      router.push(`/search?${params.toString()}`);
    });
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      inputRef.current?.focus();
      return;
    }

    saveSearchHistoryTerm(trimmed);
    navigateWithQuery(trimmed);
  }

  function handleClear() {
    setQuery("");
    inputRef.current?.focus();
    if (initialQuery) {
      const target = activeTab && activeTab !== "all" ? `/search?tab=${encodeURIComponent(activeTab)}` : "/search";
      startTransition(() => {
        router.push(target);
      });
    }
  }

  return (
    <form className={styles.formRow} onSubmit={handleSubmit} role="search" autoComplete="off">
      <div className={styles.inputBox}>
        <Search size={19} strokeWidth={2} className={styles.searchIcon} aria-hidden="true" />
        <input
          ref={inputRef}
          id="search-query"
          name="q"
          aria-label="Cari postingan, grup, event, atau orang"
          type="search"
          placeholder="Cari...."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          maxLength={80}
          enterKeyHint="search"
        />
        {query.length > 0 && (
          <button
            type="button"
            className={styles.clearInputButton}
            onClick={handleClear}
            aria-label="Hapus teks pencarian"
          >
            <X size={15} strokeWidth={2.4} aria-hidden="true" />
          </button>
        )}
      </div>

      <button
        className={styles.submit}
        type="submit"
        disabled={isPending}
        aria-label="Jalankan pencarian"
      >
        {isPending ? (
          <Loader2 size={18} className={styles.spinner} aria-hidden="true" />
        ) : (
          <Search size={18} strokeWidth={2.2} aria-hidden="true" />
        )}
      </button>
    </form>
  );
}
