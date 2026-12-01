"use client";

import { useRealtimeRefresh } from "@/lib/realtime/use-realtime";

type Props = {
  topics?: string[];
  includeUser?: boolean;
  types?: string[];
};

/** Tidak menampilkan apa pun; memuat ulang halaman server saat ada kejadian realtime yang relevan. */
export function RealtimeRefresh({ topics = [], includeUser = false, types }: Props) {
  useRealtimeRefresh(topics, { includeUser, types });
  return null;
}
