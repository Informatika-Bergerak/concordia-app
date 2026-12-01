// Manajer sambungan WebSocket realtime di browser: SATU sambungan per tab yang dipakai bersama semua
// komponen. Komponen mendaftarkan topik yang diinginkan; manajer mengirim daftar gabungannya ke server
// (`{op:"set"}`) tanpa menyambung ulang. Memakai /ws/realtime, terpisah dari /ws/forum.

export type ClientEvent = {
  id: number;
  topics: string[];
  type: string;
  data?: Record<string, string | number | boolean>;
};

export type RealtimeHandler = {
  topics: ReadonlySet<string>;
  /** Ikut menerima kejadian pada kanal pribadi pengguna (chat, notifikasi untuk dirinya). */
  includeUser: boolean;
  onEvent: (event: ClientEvent) => void;
  onStatus?: (connected: boolean) => void;
};

const WS_PATH = "/ws/realtime";
const BASE_RETRY_MS = 1_000;
const MAX_RETRY_MS = 15_000;
/** Lama sambungan tanpa pantauan (tab tersembunyi) sebelum kembali terlihat memicu sinkron ulang. */
const RESYNC_AFTER_HIDDEN_MS = 15_000;
/** Jeda sebelum sambungan ditutup setelah pendengar terakhir pergi (menahan pindah halaman dan StrictMode). */
const IDLE_CLOSE_MS = 1_500;

const handlers = new Set<RealtimeHandler>();
let socket: WebSocket | null = null;
let connected = false;
let everConnected = false;
let attempt = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let lastSent = "";
let hiddenAt: number | null = null;
let visibilityBound = false;

export function isRealtimeConnected(): boolean {
  return connected;
}

function desiredTopics(): string[] {
  const all = new Set<string>();
  for (const handler of handlers) for (const topic of handler.topics) all.add(topic);
  return [...all].sort();
}

function sendTopics() {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  const list = desiredTopics();
  const key = list.join("\n");
  if (key === lastSent) return;
  lastSent = key;
  socket.send(JSON.stringify({ op: "set", topics: list }));
}

function setConnected(value: boolean) {
  if (connected === value) return;
  connected = value;
  for (const handler of handlers) handler.onStatus?.(value);
}

function dispatch(event: ClientEvent) {
  for (const handler of [...handlers]) {
    const forUser = handler.includeUser && event.topics.some((topic) => topic.startsWith("user:"));
    const forTopic = event.topics.some((topic) => handler.topics.has(topic));
    if (event.type === "resync" || forUser || forTopic) {
      try {
        handler.onEvent(event);
      } catch (error) {
        console.error("[realtime] Pendengar gagal:", error);
      }
    }
  }
}

function connect() {
  if (socket || handlers.size === 0 || typeof window === "undefined") return;
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  let ws: WebSocket;
  try {
    ws = new WebSocket(`${protocol}//${window.location.host}${WS_PATH}`);
  } catch {
    scheduleReconnect();
    return;
  }
  socket = ws;

  ws.onopen = () => {
    attempt = 0;
    lastSent = "";
    setConnected(true);
    sendTopics();
    // Kejadian selama terputus tidak terkirim ulang: minta semua pendengar mengambil data terbaru.
    if (everConnected) dispatch({ id: -1, topics: [], type: "resync" });
    everConnected = true;
  };

  ws.onmessage = (message) => {
    if (typeof message.data !== "string") return;
    try {
      const event = JSON.parse(message.data) as ClientEvent;
      if (!event || typeof event.type !== "string" || !Array.isArray(event.topics)) return;
      if (event.type === "connected" || event.type === "subscribed") return;
      dispatch(event);
    } catch {
      // abaikan muatan rusak
    }
  };

  ws.onerror = () => ws.close();

  ws.onclose = () => {
    if (socket === ws) socket = null;
    setConnected(false);
    scheduleReconnect();
  };
}

function scheduleReconnect() {
  if (retryTimer || handlers.size === 0) return;
  const delay = Math.min(BASE_RETRY_MS * 2 ** attempt, MAX_RETRY_MS);
  attempt += 1;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    connect();
  }, delay);
}

function teardown() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  const ws = socket;
  socket = null;
  lastSent = "";
  attempt = 0;
  setConnected(false);
  ws?.close();
}

function bindVisibility() {
  if (visibilityBound || typeof document === "undefined") return;
  visibilityBound = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      return;
    }
    const away = hiddenAt === null ? 0 : Date.now() - hiddenAt;
    hiddenAt = null;
    if (handlers.size === 0) return;
    if (!socket) connect();
    else if (away >= RESYNC_AFTER_HIDDEN_MS) dispatch({ id: -1, topics: [], type: "resync" });
  });
}

/** Mendaftarkan pendengar; mengembalikan fungsi untuk berhenti. Sambungan dibuka saat pendengar pertama datang. */
export function subscribeRealtime(handler: RealtimeHandler): () => void {
  handlers.add(handler);
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = null;
  bindVisibility();
  if (!socket) connect();
  else sendTopics();
  handler.onStatus?.(connected);

  return () => {
    handlers.delete(handler);
    if (handlers.size === 0) {
      idleTimer = setTimeout(() => {
        if (handlers.size === 0) teardown();
      }, IDLE_CLOSE_MS);
    } else {
      sendTopics();
    }
  };
}
