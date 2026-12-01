import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer, type RawData } from "ws";
import type { ViewerRole } from "@/modules/report/rules";
import { authorizeTopics, type TopicLookups } from "./authorize";
import { hub, type RealtimeEvent } from "./hub";
import { MAX_TOPICS, topics } from "./topics";

// Server WebSocket untuk realtime umum (laporan dan Marketplace), terpisah dari /ws/forum.
// Satu sambungan per tab. Browser mengirim `{op:"set", topics:[...]}` (daftar topik lengkap yang
// diinginkan); server menyaring dengan authorizeTopics lalu berlangganan ke hub. Kejadian hanya
// memuat id dan slug, tidak pernah isi konten.

export const REALTIME_WS_PATH = "/ws/realtime";

const MAX_MESSAGE_BYTES = 4096;
const MESSAGES_PER_WINDOW = 30;
const RATE_WINDOW_MS = 10_000;
const DEFAULT_HEARTBEAT_MS = 25_000;
const DEFAULT_REVALIDATE_MS = 5 * 60_000;

export type RealtimeUser = { id: number; role: ViewerRole };

export type RealtimeServerOptions = {
  lookups: TopicLookups;
  /** Memeriksa ulang sesi dari cookie upgrade; null bila sudah tidak valid (logout, login di perangkat lain, nonaktif). */
  revalidate?: (cookieHeader: string) => Promise<RealtimeUser | null>;
  heartbeatMs?: number;
  revalidateMs?: number;
};

/** Origin harus sama dengan Host. Mencegah situs lain membuka WebSocket memakai cookie pengguna (CSWSH). */
export function isSameOrigin(req: Pick<IncomingMessage, "headers">): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // klien non-browser tidak mengirim Origin; keamanan tetap bertumpu pada cookie sesi
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

type AliveSocket = WebSocket & { isAlive?: boolean };

export function createRealtimeServer(options: RealtimeServerOptions) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });

  wss.on("connection", (socket: AliveSocket, req: IncomingMessage, initialUser: RealtimeUser, release: () => void) => {
    let user = initialUser;
    let lastRequested: string[] = [];
    const subscribed = new Map<string, () => void>();
    let windowStart = Date.now();
    let windowCount = 0;
    let queue: Promise<void> = Promise.resolve();

    socket.isAlive = true;
    socket.on("pong", () => {
      socket.isAlive = true;
    });

    const send = (payload: RealtimeEvent | { id: 0; topics: []; type: string; data?: Record<string, string> }) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
    };
    const listener = (event: RealtimeEvent) => send(event);

    const subscribe = (topic: string) => {
      if (!subscribed.has(topic)) subscribed.set(topic, hub.subscribe([topic], listener));
    };

    /** Menyelaraskan langganan dengan daftar yang diminta (setelah disaring hak aksesnya). */
    async function apply(requested: string[]) {
      lastRequested = requested;
      const allowed = new Set(await authorizeTopics(user, requested, options.lookups));
      allowed.add(topics.user(user.id));
      for (const [topic, unsubscribe] of subscribed) {
        if (allowed.has(topic)) continue;
        unsubscribe();
        subscribed.delete(topic);
      }
      for (const topic of allowed) subscribe(topic);
      send({ id: 0, topics: [], type: "subscribed", data: { topics: [...allowed].join(",") } });
    }

    const enqueue = (task: () => Promise<void>) => {
      queue = queue.then(task).catch((error) => console.error("[ws-realtime] Gagal memproses pesan:", (error as Error).message));
    };

    subscribe(topics.user(user.id));
    send({ id: 0, topics: [], type: "connected" });

    socket.on("message", (raw: RawData, isBinary: boolean) => {
      const now = Date.now();
      if (now - windowStart > RATE_WINDOW_MS) {
        windowStart = now;
        windowCount = 0;
      }
      if (++windowCount > MESSAGES_PER_WINDOW) {
        socket.close(1008, "Terlalu banyak pesan");
        return;
      }
      if (isBinary) {
        socket.close(1003, "Hanya teks");
        return;
      }

      let message: unknown;
      try {
        message = JSON.parse(raw.toString());
      } catch {
        return;
      }
      const { op, topics: requested } = (message ?? {}) as { op?: unknown; topics?: unknown };
      if (op !== "set" || !Array.isArray(requested)) return;
      const list = requested.filter((t): t is string => typeof t === "string" && t.length <= 160).slice(0, MAX_TOPICS);
      enqueue(() => apply(list));
    });

    // Sesi bisa berakhir saat sambungan masih terbuka: periksa ulang berkala dan putus bila tidak valid.
    const revalidateTimer = options.revalidate
      ? setInterval(() => {
          enqueue(async () => {
            const current = await options.revalidate!(req.headers.cookie ?? "");
            if (!current || current.id !== user.id) {
              socket.close(4401, "Sesi berakhir");
              return;
            }
            if (current.role !== user.role) {
              user = current;
              await apply(lastRequested); // hak berubah: cabut topik yang tidak lagi boleh
            }
          });
        }, options.revalidateMs ?? DEFAULT_REVALIDATE_MS)
      : null;

    socket.on("close", () => {
      if (revalidateTimer) clearInterval(revalidateTimer);
      for (const unsubscribe of subscribed.values()) unsubscribe();
      subscribed.clear();
      release();
    });
    socket.on("error", () => socket.close());
  });

  const heartbeat = setInterval(() => {
    for (const client of wss.clients as Set<AliveSocket>) {
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }, options.heartbeatMs ?? DEFAULT_HEARTBEAT_MS);

  return {
    wss,
    /** "ok" bila sambungan diterima; "forbidden" bila Origin asing; "limit" bila pengguna melewati batas sambungan. */
    accept(req: IncomingMessage, socket: Duplex, head: Buffer, user: RealtimeUser): "ok" | "forbidden" | "limit" {
      if (!isSameOrigin(req)) return "forbidden";
      const release = hub.acquire(user.id);
      if (!release) return "limit";
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req, user, release);
      });
      return "ok";
    },
    close() {
      clearInterval(heartbeat);
      for (const client of wss.clients) client.terminate();
      wss.close();
    },
  };
}
