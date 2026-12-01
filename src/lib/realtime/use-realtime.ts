"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { isRealtimeConnected, subscribeRealtime, type ClientEvent } from "./client";

type Options = {
  /** Ikut menerima kejadian kanal pribadi pengguna (mis. pesan chat baru untuknya). */
  includeUser?: boolean;
  /** false = tidak berlangganan (mis. percakapan yang belum dibuat). */
  enabled?: boolean;
};

/** Berlangganan topik dan menerima kejadiannya. `connected` true selama WebSocket tersambung. */
export function useRealtime(topics: readonly string[], onEvent: (event: ClientEvent) => void, options: Options = {}): { connected: boolean } {
  const { includeUser = false, enabled = true } = options;
  const [connected, setConnected] = useState(() => isRealtimeConnected());
  const onEventRef = useRef(onEvent);
  const topicKey = topics.join("\n");

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!enabled) return;
    return subscribeRealtime({
      topics: new Set(topicKey ? topicKey.split("\n") : []),
      includeUser,
      onEvent: (event) => onEventRef.current(event),
      onStatus: setConnected,
    });
  }, [topicKey, includeUser, enabled]);

  return { connected: enabled && connected };
}

type RefreshOptions = Options & {
  /** Hanya kejadian dengan tipe berawalan ini yang memicu muat ulang (mis. ["chat.", "listing."]). Kosong = semua. */
  types?: readonly string[];
  /** Syarat tambahan (mis. hanya percakapan yang sedang dibuka). Kejadian "resync" selalu lolos. */
  filter?: (event: ClientEvent) => boolean;
  /** Jeda penggabungan kejadian beruntun menjadi satu muat ulang (milidetik). */
  delay?: number;
};

/**
 * Memuat ulang data halaman server (router.refresh) saat ada kejadian yang relevan. Kejadian beruntun
 * digabung; bila tab sedang tersembunyi, muat ulang ditunda sampai tab kembali terlihat.
 */
export function useRealtimeRefresh(topics: readonly string[], options: RefreshOptions = {}): { connected: boolean } {
  const { types, filter, delay = 300, ...rest } = options;
  const router = useRouter();
  const [, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);
  const typeKey = types?.join("|") ?? "";

  const refresh = useCallback(() => {
    dirty.current = false;
    startTransition(() => router.refresh());
  }, [router]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && dirty.current) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [refresh]);

  return useRealtime(
    topics,
    (event) => {
      if (event.type !== "resync") {
        if (typeKey && !typeKey.split("|").some((prefix) => event.type.startsWith(prefix))) return;
        if (filter && !filter(event)) return;
      }
      if (document.visibilityState === "hidden") {
        dirty.current = true;
        return;
      }
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(refresh, delay);
    },
    rest,
  );
}
