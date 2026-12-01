import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { hub, MAX_CONNECTIONS_PER_USER } from "../src/lib/realtime/hub";
import { createRealtimeServer, isSameOrigin, REALTIME_WS_PATH, type RealtimeUser } from "../src/lib/realtime/ws-server";

// Uji sambungan WebSocket sungguhan (server HTTP di port acak, klien `ws` asli, hub asli).
// Autentikasi disimulasikan lewat header x-test-user ("id:ROLE"); pencarian data memakai tabel kecil.

const LISTINGS: Record<string, { sellerId: number; isActive: boolean }> = {
  "aktif-aaa111": { sellerId: 7, isActive: true },
};
const REPORTS: Record<string, { authorId: number; visibility: "PUBLIC" | "ANONYMOUS" | "PRIVATE" }> = {
  "privat-bbb222": { authorId: 7, visibility: "PRIVATE" },
};

let server: Server;
let realtime: ReturnType<typeof createRealtimeServer>;
let url: string;
let revalidate: (cookie: string) => Promise<RealtimeUser | null> = async () => ({ id: 0, role: "USER" });
let revalidateMs = 60_000;
const open: WebSocket[] = [];

function parseUser(header: string | string[] | undefined): RealtimeUser | null {
  const [id, role] = String(header ?? "").split(":");
  return id && role ? { id: Number(id), role: role as RealtimeUser["role"] } : null;
}

beforeEach(async () => {
  revalidate = async () => ({ id: 0, role: "USER" });
  realtime = createRealtimeServer({
    lookups: { listing: async (s) => LISTINGS[s] ?? null, report: async (s) => REPORTS[s] ?? null },
    revalidate: (cookie) => revalidate(cookie),
    revalidateMs,
  });
  server = createServer();
  server.on("upgrade", (req, socket, head) => {
    const user = parseUser(req.headers["x-test-user"]);
    const reject = (line: string) => { socket.write(`HTTP/1.1 ${line}\r\nConnection: close\r\n\r\n`); socket.destroy(); };
    if (!user) return reject("401 Unauthorized");
    const result = realtime.accept(req, socket, head, user);
    if (result === "forbidden") reject("403 Forbidden");
    else if (result === "limit") reject("429 Too Many Requests");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}${REALTIME_WS_PATH}`;
});

afterEach(async () => {
  for (const ws of open.splice(0)) ws.terminate();
  realtime.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  // Pelepasan langganan terjadi saat server memproses penutupan; tunggu hub kosong agar tes berikutnya
  // memulai dari keadaan bersih.
  for (let i = 0; i < 50 && hub.stats().listeners > 0; i++) await new Promise((r) => setTimeout(r, 10));
});

type Msg = { id: number; topics: string[]; type: string; data?: Record<string, string | number> };

/** Membuka sambungan dan mengumpulkan pesan; `next(type)` menunggu pesan bertipe tertentu. */
async function connect(user: string, headers: Record<string, string> = {}) {
  const ws = new WebSocket(url, { headers: { "x-test-user": user, ...headers } });
  open.push(ws);
  const messages: Msg[] = [];
  const waiters: { type: string; resolve: (m: Msg) => void }[] = [];
  ws.on("message", (raw) => {
    const msg = JSON.parse(raw.toString()) as Msg;
    messages.push(msg);
    for (const w of [...waiters]) if (w.type === msg.type) { waiters.splice(waiters.indexOf(w), 1); w.resolve(msg); }
  });
  const closed = new Promise<{ code: number }>((resolve) => ws.on("close", (code) => resolve({ code })));
  await new Promise<void>((resolve, reject) => { ws.once("open", () => resolve()); ws.once("error", reject); ws.once("unexpected-response", (_r, res) => reject(new Error(`HTTP ${res.statusCode}`))); });
  const next = (type: string, timeout = 1500) =>
    new Promise<Msg>((resolve, reject) => {
      const found = messages.find((m, i) => m.type === type && i >= cursor[type]!);
      const timer = setTimeout(() => reject(new Error(`timeout menunggu ${type}`)), timeout);
      if (found) { cursor[type] = messages.indexOf(found) + 1; clearTimeout(timer); resolve(found); return; }
      waiters.push({ type, resolve: (m) => { clearTimeout(timer); cursor[type] = messages.indexOf(m) + 1; resolve(m); } });
    });
  const cursor: Record<string, number> = new Proxy({}, { get: (t: Record<string, number>, k: string) => t[k] ?? 0, set: (t: Record<string, number>, k: string, v: number) => ((t[k] = v), true) });
  const set = async (topics: string[]) => { ws.send(JSON.stringify({ op: "set", topics })); return next("subscribed"); };
  const quiet = (ms = 150) => new Promise((r) => setTimeout(r, ms));
  return { ws, messages, next, set, closed, quiet };
}

describe("WebSocket realtime", () => {
  it("menyambut dengan 'connected' dan langsung memberi kanal pribadi pengguna", async () => {
    const c = await connect("5:USER");
    await c.next("connected");
    hub.publish(["user:5"], "chat.message", { conversationId: 3 });
    expect((await c.next("chat.message")).data).toEqual({ conversationId: 3 });
  });

  it("kanal pribadi orang lain tidak pernah sampai", async () => {
    const c = await connect("5:USER");
    await c.next("connected");
    hub.publish(["user:6"], "chat.message", { conversationId: 3 });
    await c.quiet();
    expect(c.messages.filter((m) => m.type === "chat.message")).toHaveLength(0);
  });

  it("set topik: hanya yang berhak yang diterima, balasan 'subscribed' memuat daftar akhirnya", async () => {
    const c = await connect("5:USER");
    const ack = await c.set(["marketplace", "listing:aktif-aaa111", "reports:admin", "report:privat-bbb222", "user:7", "listing:tidak-ada-ccc333"]);
    expect(ack.data?.topics?.toString().split(",").sort()).toEqual(["listing:aktif-aaa111", "marketplace", "user:5"]);

    hub.publish(["reports:admin"], "report.created", { slug: "x" });
    hub.publish(["user:7"], "chat.message", {});
    hub.publish(["marketplace"], "listing.created", { slug: "y" });
    await c.next("listing.created");
    expect(c.messages.map((m) => m.type)).not.toContain("report.created");
    expect(c.messages.map((m) => m.type)).not.toContain("chat.message");
  });

  it("admin menerima antrean admin dan laporan Private; peran lain tidak", async () => {
    const admin = await connect("1:ADMIN");
    const ack = await admin.set(["reports:admin", "report:privat-bbb222", "marketplace"]);
    expect(ack.data?.topics).toContain("reports:admin");
    expect(ack.data?.topics).toContain("report:privat-bbb222");
    expect(ack.data?.topics).not.toContain("marketplace"); // admin tidak memakai Marketplace
    hub.publish(["reports:admin"], "report.created", { slug: "baru" });
    expect((await admin.next("report.created")).data?.slug).toBe("baru");
  });

  it("set berikutnya menggantikan daftar: topik yang dibuang berhenti mengirim", async () => {
    const c = await connect("5:USER");
    await c.set(["marketplace"]);
    hub.publish(["marketplace"], "listing.created", { slug: "a" });
    await c.next("listing.created");
    await c.set([]);
    hub.publish(["marketplace"], "listing.created", { slug: "b" });
    await c.quiet();
    expect(c.messages.filter((m) => m.type === "listing.created")).toHaveLength(1);
  });

  it("kejadian ke beberapa topik yang diikuti tiba sekali, dengan semua topik yang cocok", async () => {
    const c = await connect("7:USER");
    await c.set(["listing:aktif-aaa111", "marketplace"]);
    hub.publish(["marketplace", "listing:aktif-aaa111", "user:7"], "listing.updated", { slug: "aktif-aaa111" });
    const event = await c.next("listing.updated");
    expect(event.topics.sort()).toEqual(["listing:aktif-aaa111", "marketplace", "user:7"]);
    await c.quiet();
    expect(c.messages.filter((m) => m.type === "listing.updated")).toHaveLength(1);
  });

  it("dua tab pengguna yang sama menerima kejadian pribadi di keduanya", async () => {
    const a = await connect("5:USER");
    const b = await connect("5:USER");
    await a.next("connected");
    await b.next("connected");
    hub.publish(["user:5"], "chat.message", { conversationId: 1 });
    await a.next("chat.message");
    await b.next("chat.message");
  });

  it("tanpa sesi: sambungan ditolak 401", async () => {
    await expect(connect("")).rejects.toThrow("401");
  });

  it("Origin asing ditolak 403; Origin yang sama diterima", async () => {
    await expect(connect("5:USER", { Origin: "https://situs-jahat.example" })).rejects.toThrow("403");
    const host = new URL(url).host;
    const ok = await connect("5:USER", { Origin: `http://${host}` });
    await ok.next("connected");
  });

  it("isSameOrigin: tanpa Origin lolos, Origin rusak ditolak", () => {
    expect(isSameOrigin({ headers: { host: "a.com" } })).toBe(true);
    expect(isSameOrigin({ headers: { host: "a.com", origin: "https://a.com" } })).toBe(true);
    expect(isSameOrigin({ headers: { host: "a.com", origin: "https://b.com" } })).toBe(false);
    expect(isSameOrigin({ headers: { host: "a.com", origin: "bukan-url" } })).toBe(false);
  });

  it("batas sambungan per pengguna: yang melebihi ditolak 429, pengguna lain tidak terpengaruh, dan pulih setelah ditutup", async () => {
    const mine = [];
    for (let i = 0; i < MAX_CONNECTIONS_PER_USER; i++) mine.push(await connect("9:USER"));
    await expect(connect("9:USER")).rejects.toThrow("429");
    await (await connect("10:USER")).next("connected");

    mine[0].ws.close();
    await mine[0].closed;
    await new Promise((r) => setTimeout(r, 50));
    await (await connect("9:USER")).next("connected");
  });

  it("menutup sambungan melepas langganan dan jatah sambungan (tidak bocor)", async () => {
    const before = hub.stats();
    const c = await connect("5:USER");
    await c.set(["marketplace"]);
    expect(hub.stats().listeners).toBeGreaterThan(before.listeners);
    c.ws.close();
    await c.closed;
    await new Promise((r) => setTimeout(r, 50));
    expect(hub.stats()).toEqual(before);
  });

  it("pesan rusak diabaikan tanpa memutus sambungan", async () => {
    const c = await connect("5:USER");
    await c.next("connected");
    c.ws.send("bukan json");
    c.ws.send(JSON.stringify({ op: "hapus-semua" }));
    c.ws.send(JSON.stringify({ op: "set", topics: "bukan-array" }));
    c.ws.send(JSON.stringify({ op: "set", topics: [1, null, {}, "marketplace"] }));
    const ack = await c.next("subscribed");
    expect(ack.data?.topics).toContain("marketplace");
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
  });

  it("pesan biner ditutup 1003; muatan terlalu besar ditutup 1009; banjir pesan ditutup 1008", async () => {
    const bin = await connect("5:USER");
    bin.ws.send(Buffer.from([1, 2, 3]));
    expect((await bin.closed).code).toBe(1003);

    const big = await connect("5:USER");
    big.ws.send(JSON.stringify({ op: "set", topics: ["x".repeat(10_000)] }));
    expect((await big.closed).code).toBe(1009);

    const flood = await connect("5:USER");
    for (let i = 0; i < 40; i++) flood.ws.send(JSON.stringify({ op: "set", topics: [] }));
    expect((await flood.closed).code).toBe(1008);
  });
});

describe("pemeriksaan ulang sesi", () => {
  it("sesi yang sudah tidak valid memutus sambungan (4401)", async () => {
    realtime.close();
    revalidate = async () => null;
    realtime = createRealtimeServer({ lookups: { listing: async () => null, report: async () => null }, revalidate: (c) => revalidate(c), revalidateMs: 60 });
    server.removeAllListeners("upgrade");
    server.on("upgrade", (req, socket, head) => realtime.accept(req, socket, head, { id: 5, role: "USER" }));
    const c = await connect("5:USER");
    expect((await c.closed).code).toBe(4401);
  });

  it("peran diturunkan: topik admin dicabut tanpa memutus sambungan", async () => {
    realtime.close();
    let role: RealtimeUser["role"] = "ADMIN";
    realtime = createRealtimeServer({
      lookups: { listing: async () => null, report: async () => null },
      revalidate: async () => ({ id: 1, role }),
      revalidateMs: 80,
    });
    server.removeAllListeners("upgrade");
    server.on("upgrade", (req, socket, head) => realtime.accept(req, socket, head, { id: 1, role: "ADMIN" }));

    const c = await connect("1:ADMIN");
    const first = await c.set(["reports:admin"]);
    expect(first.data?.topics).toContain("reports:admin");

    role = "USER";
    const revised = await c.next("subscribed");
    expect(revised.data?.topics).not.toContain("reports:admin");
    hub.publish(["reports:admin"], "report.created", { slug: "z" });
    await c.quiet();
    expect(c.messages.map((m) => m.type)).not.toContain("report.created");
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
  });
});
