// Hub pub/sub dalam memori untuk realtime. Server action memanggil `publish` setelah data tersimpan;
// setiap sambungan SSE (/api/realtime) berlangganan topiknya dan meneruskan kejadian ke browser.
//
// Batasan yang disengaja: hub hidup di satu proses Node. Cocok untuk `next dev` dan `next start` pada
// satu instans. Bila aplikasi dijalankan di banyak instans atau serverless, kejadian tidak melintasi
// instans; ganti isi kelas ini dengan Redis pub/sub atau Postgres LISTEN/NOTIFY tanpa mengubah pemanggil.

export type EventData = Record<string, string | number | boolean>;

/** Kejadian yang dikirim ke browser. Muatan hanya berisi id/slug, tidak pernah isi konten. */
export type RealtimeEvent = {
  id: number;
  /** Topik pengiriman yang cocok dengan langganan penerima ini. */
  topics: string[];
  type: string;
  data?: EventData;
};

export type RealtimeListener = (event: RealtimeEvent) => void;

/** Batas sambungan SSE bersamaan per pengguna (beberapa tab dan perangkat). */
export const MAX_CONNECTIONS_PER_USER = 8;

class RealtimeHub {
  private readonly listeners = new Map<string, Set<RealtimeListener>>();
  private readonly connections = new Map<number, number>();
  private nextId = 1;

  /** Berlangganan beberapa topik sekaligus; mengembalikan fungsi berhenti berlangganan. */
  subscribe(topicList: readonly string[], listener: RealtimeListener): () => void {
    const joined = [...new Set(topicList)];
    for (const topic of joined) {
      const set = this.listeners.get(topic) ?? new Set<RealtimeListener>();
      set.add(listener);
      this.listeners.set(topic, set);
    }
    return () => {
      for (const topic of joined) {
        const set = this.listeners.get(topic);
        if (!set) continue;
        set.delete(listener);
        if (set.size === 0) this.listeners.delete(topic);
      }
    };
  }

  /**
   * Menyiarkan satu kejadian ke semua topik yang disebut. Penerima yang berlangganan lebih dari satu
   * topik tujuan hanya menerima satu salinan (dengan daftar topik yang cocok). Kegagalan satu penerima
   * tidak memengaruhi yang lain dan tidak pernah dilempar ke pemanggil. Mengembalikan jumlah penerima.
   */
  publish(topicList: readonly string[], type: string, data?: EventData): number {
    const matched = new Map<RealtimeListener, string[]>();
    for (const topic of new Set(topicList)) {
      for (const listener of this.listeners.get(topic) ?? []) {
        const list = matched.get(listener);
        if (list) list.push(topic);
        else matched.set(listener, [topic]);
      }
    }
    if (matched.size === 0) return 0;

    const id = this.nextId++;
    for (const [listener, matchedTopics] of matched) {
      try {
        listener({ id, topics: matchedTopics, type, ...(data && { data }) });
      } catch (error) {
        console.error("[realtime] Penerima gagal:", (error as Error).message);
      }
    }
    return matched.size;
  }

  /** Mencatat satu sambungan baru; null bila pengguna sudah mencapai batas. */
  acquire(userId: number, max = MAX_CONNECTIONS_PER_USER): (() => void) | null {
    const current = this.connections.get(userId) ?? 0;
    if (current >= max) return null;
    this.connections.set(userId, current + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const left = (this.connections.get(userId) ?? 1) - 1;
      if (left <= 0) this.connections.delete(userId);
      else this.connections.set(userId, left);
    };
  }

  /** Untuk pemantauan dan pengujian. */
  stats() {
    return {
      topics: this.listeners.size,
      listeners: [...this.listeners.values()].reduce((sum, set) => sum + set.size, 0),
      connectedUsers: this.connections.size,
    };
  }
}

// Disimpan di globalThis: Next dapat memuat modul ini lebih dari sekali (bundel route handler dan server
// action terpisah, serta HMR di mode dev). Tanpa ini, penerbit dan pelanggan bisa memegang hub berbeda.
const store = globalThis as typeof globalThis & { __concordiaRealtimeHub?: RealtimeHub };
export const hub = (store.__concordiaRealtimeHub ??= new RealtimeHub());

/** Menyiarkan kejadian tanpa pernah menggagalkan pemanggil (server action tetap berhasil walau realtime bermasalah). */
export function publish(topicList: readonly string[], type: string, data?: EventData): void {
  try {
    hub.publish(topicList, type, data);
  } catch (error) {
    console.error("[realtime] Gagal menyiarkan kejadian:", (error as Error).message);
  }
}
