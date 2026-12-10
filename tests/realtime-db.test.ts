import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import WebSocket from "ws";

/* Uji integrasi realtime terhadap PostgreSQL sungguhan: server action benar-benar menerbitkan kejadian
 * ke topik yang tepat, otorisasi topik memakai data asli, dan seluruh jalur sampai ke browser lewat
 * WebSocket sungguhan. Dilewati bila MARKETPLACE_TEST_DATABASE_URL tidak diisi (CI tanpa database).
 * Data uji memakai awalan username "rtdb_" dan dibersihkan sendiri. */

const URL = process.env.MARKETPLACE_TEST_DATABASE_URL;

const h = vi.hoisted(() => ({ current: { id: 0, role: "USER" as "USER" | "MODERATOR" | "ADMIN" } }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/cloudinary/upload", () => ({ deleteAsset: vi.fn(async () => undefined) }));
vi.mock("@/lib/auth/guards", () => ({
  requireRole: vi.fn(async (allowed: string[]) => {
    if (!allowed.includes(h.current.role)) throw new Error("NEXT_REDIRECT");
    return { user: { ...h.current } };
  }),
}));
vi.mock("@/lib/db", async () => {
  const { PrismaPg } = await import("@prisma/adapter-pg");
  const { PrismaClient } = await import("@/generated/prisma/client");
  return { prisma: new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.MARKETPLACE_TEST_DATABASE_URL }) }) };
});

type Role = "USER" | "MODERATOR" | "ADMIN";
type Msg = { id: number; topics: string[]; type: string; data?: Record<string, string | number> };

describe.skipIf(!URL)("Realtime (database sungguhan)", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let prisma: any;
  let hubModule: typeof import("../src/lib/realtime/hub");
  let authorize: typeof import("../src/lib/realtime/authorize");
  let wsModule: typeof import("../src/lib/realtime/ws-server");
  let marketplace: typeof import("../src/modules/marketplace/actions");
  let engagement: typeof import("../src/modules/marketplace/engagement-actions");
  let chat: typeof import("../src/modules/marketplace/chat-actions");
  let reports: typeof import("../src/modules/report/actions");
  let reportQueries: typeof import("../src/modules/report/queries");

  const users = {} as Record<"seller" | "buyer" | "stranger" | "admin" | "admin2", { id: number; role: Role }>;
  const as = (who: keyof typeof users) => { h.current = { ...users[who] }; };

  const unsubs: (() => void)[] = [];
  /** Mengamati hub langsung: topik -> kejadian yang diterima. */
  function observe(topicList: string[]) {
    const seen: Record<string, Msg[]> = {};
    for (const topic of topicList) {
      seen[topic] = [];
      unsubs.push(hubModule.hub.subscribe([topic], (e) => seen[topic].push(e as Msg)));
    }
    return seen;
  }

  let n = 1;
  const photo = () => {
    const publicId = `concordia/marketplace/123e4567-e89b-12d3-a456-4266141${String(500 + n++).padStart(5, "0")}`;
    return { url: `https://res.cloudinary.com/demo/image/upload/v1/${publicId}.jpg`, publicId, format: "jpg" as const, bytes: 1000 };
  };
  async function newListing() {
    as("seller");
    const r = await marketplace.createListingAction({
      title: "Kamera Mirrorless", price: 4_000_000, category: "ELECTRONICS", condition: "USED", availability: "AVAILABLE",
      description: "Lengkap dengan lensa kit dan tas.", location: "Kampus", allowCod: true, allowShipping: false, photos: [photo()],
    });
    if (!r.ok) throw new Error(r.error);
    return r;
  }
  async function newReport(
    visibility: "PUBLIC" | "PRIVATE" | "ANONYMOUS",
    category: "FASILITAS" | "LAPORAN_EVENT" | "LAINNYA" = "FASILITAS",
    categoryOther?: string,
  ) {
    as("buyer");
    const r = await reports.createReportAction({
      title: "Lampu koridor mati", description: "Lampu di koridor lantai 2 mati sejak kemarin.", location: "Gedung A lantai 2",
      category, categoryOther, occurredAt: "2026-10-11", visibility,
    });
    if (!r.ok) throw new Error(r.error);
    return r;
  }

  async function cleanup() {
    const ids = (await prisma.user.findMany({ where: { username: { startsWith: "rtdb_" } }, select: { id: true } })).map((u: { id: number }) => u.id);
    if (ids.length === 0) return;
    await prisma.report.deleteMany({ where: { authorId: { in: ids } } });
    await prisma.listing.deleteMany({ where: { sellerId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db"));
    hubModule = await import("../src/lib/realtime/hub");
    authorize = await import("../src/lib/realtime/authorize");
    wsModule = await import("../src/lib/realtime/ws-server");
    marketplace = await import("../src/modules/marketplace/actions");
    engagement = await import("../src/modules/marketplace/engagement-actions");
    chat = await import("../src/modules/marketplace/chat-actions");
    reports = await import("../src/modules/report/actions");
    reportQueries = await import("../src/modules/report/queries");

    await cleanup();
    const make = async (key: keyof typeof users, role: Role) => {
      const u = await prisma.user.create({
        data: { username: `rtdb_${key}`, name: `Uji ${key}`, passwordHash: "x", role, mustChangePassword: false },
        select: { id: true },
      });
      users[key] = { id: u.id, role };
    };
    await make("seller", "USER");
    await make("buyer", "USER");
    await make("stranger", "MODERATOR");
    await make("admin", "ADMIN");
    await make("admin2", "ADMIN");
  });

  afterAll(async () => {
    if (prisma) {
      await cleanup();
      await prisma.$disconnect();
    }
  });

  beforeEach(async () => {
    await prisma.report.deleteMany({ where: { author: { username: { startsWith: "rtdb_" } } } });
    await prisma.listing.deleteMany({ where: { seller: { username: { startsWith: "rtdb_" } } } });
  });
  afterEach(() => { while (unsubs.length) unsubs.pop()!(); });

  describe("aksi Marketplace menerbitkan kejadian", () => {
    it("tawaran dibuat, diubah, ditandai terjual, dinonaktifkan, dihapus: beranda, halaman tawaran, dan penjual diberi tahu", async () => {
      const seen = observe(["marketplace", `user:${users.seller.id}`, `user:${users.buyer.id}`]);
      const r = await newListing();
      expect(seen["marketplace"].map((e) => e.type)).toEqual(["listing.created"]);

      const page = observe([`listing:${r.slug}`]);
      as("seller");
      await marketplace.setListingAvailabilityAction({ listingId: r.id, availability: "SOLD" });
      await marketplace.setListingActiveAction({ listingId: r.id, isActive: false });
      await marketplace.deleteListingAction({ listingId: r.id });

      expect(seen["marketplace"].map((e) => e.type)).toEqual(["listing.created", "listing.status", "listing.status", "listing.deleted"]);
      expect(page[`listing:${r.slug}`].map((e) => e.type)).toEqual(["listing.status", "listing.status", "listing.deleted"]);
      expect(seen[`user:${users.seller.id}`]).toHaveLength(4);
      expect(seen[`user:${users.buyer.id}`]).toHaveLength(0); // pembeli tidak diganggu
    });

    it("aksi yang ditolak tidak menerbitkan apa pun", async () => {
      const r = await newListing();
      const seen = observe(["marketplace", `listing:${r.slug}`]);
      as("buyer");
      expect((await marketplace.setListingActiveAction({ listingId: r.id, isActive: false })).ok).toBe(false);
      expect((await marketplace.deleteListingAction({ listingId: r.id })).ok).toBe(false);
      expect(seen["marketplace"]).toHaveLength(0);
      expect(seen[`listing:${r.slug}`]).toHaveLength(0);
    });

    it("chat: pesan pembeli dan balasan penjual sampai ke kedua pihak, bukan ke orang lain", async () => {
      const r = await newListing();
      const seen = observe([`user:${users.seller.id}`, `user:${users.buyer.id}`, `user:${users.stranger.id}`]);
      as("buyer");
      const start = await chat.startConversationAction({ listingId: r.id, text: "Masih ada?" });
      if (!start.ok) throw new Error(start.error);
      as("seller");
      await chat.sendMessageAction({ conversationId: start.conversationId, text: "Ada" });
      as("buyer");
      await chat.makeOfferAction({ listingId: r.id, amount: 3_500_000 });

      for (const who of ["seller", "buyer"] as const) {
        const events = seen[`user:${users[who].id}`];
        expect(events.map((e) => e.type)).toEqual(["chat.message", "chat.message", "chat.message"]);
        expect(events.every((e) => e.data?.conversationId === start.conversationId)).toBe(true);
      }
      expect(seen[`user:${users.stranger.id}`]).toHaveLength(0);
    });

    it("komentar: yang membuka tawaran dan penjual diberi tahu; simpan hanya ke penjual", async () => {
      const r = await newListing();
      const seen = observe([`listing:${r.slug}`, `user:${users.seller.id}`, "marketplace"]);
      as("buyer");
      const c = await engagement.addCommentAction({ listingId: r.id, text: "Bisa nego?" });
      if (!c.ok) throw new Error(c.error);
      await engagement.deleteCommentAction({ commentId: c.id });
      expect(seen[`listing:${r.slug}`].map((e) => e.type)).toEqual(["comment.changed", "comment.changed"]);

      const before = seen[`user:${users.seller.id}`].length;
      await engagement.setListingSavedAction({ listingId: r.id, saved: true });
      const added = seen[`user:${users.seller.id}`].slice(before);
      expect(added.map((e) => e.type)).toEqual(["listing.saved"]);
      expect(seen[`listing:${r.slug}`]).toHaveLength(2); // simpan tidak mengganggu halaman tawaran
      expect(seen["marketplace"].map((e) => e.type)).not.toContain("listing.saved");
    });
  });

  describe("aksi laporan menerbitkan kejadian", () => {
    it("menyimpan nama kategori yang diisi saat memilih Lainnya", async () => {
      const rep = await newReport("PUBLIC", "LAINNYA", "Transportasi kampus");
      const saved = await prisma.report.findUnique({
        where: { id: rep.id },
        select: { category: true, categoryOther: true },
      });
      expect(saved).toEqual({ category: "LAINNYA", categoryOther: "Transportasi kampus" });
    });

    it("laporan Public: antrean admin, pelapor, dan daftar publik diberi tahu; Private tidak masuk daftar publik", async () => {
      const seen = observe(["reports", "reports:admin", `user:${users.buyer.id}`, `user:${users.seller.id}`]);
      const pub = await newReport("PUBLIC");
      expect(seen["reports"].map((e) => e.data?.slug)).toEqual([pub.slug]);
      expect(seen["reports:admin"]).toHaveLength(1);
      expect(seen[`user:${users.buyer.id}`]).toHaveLength(1);

      await newReport("PRIVATE");
      expect(seen["reports"]).toHaveLength(1); // laporan Private tidak diumumkan ke daftar publik
      expect(seen["reports:admin"]).toHaveLength(2);
      expect(seen[`user:${users.seller.id}`]).toHaveLength(0);
    });

    it("laporan baru membuat notifikasi hanya untuk semua admin aktif", async () => {
      const rep = await newReport("PRIVATE");
      const notifications = await prisma.reportStatusNotification.findMany({
        where: { statusHistory: { reportId: rep.id, fromStatus: null } },
        select: { recipientId: true },
      });
      expect(notifications.map((item: { recipientId: number }) => item.recipientId).sort((a: number, b: number) => a - b))
        .toEqual([users.admin.id, users.admin2.id].sort((a, b) => a - b));
      expect(await reportQueries.getUnreadReportStatusNotificationCount(users.admin.id)).toBe(1);
      expect(await reportQueries.getUnreadReportStatusNotificationCount(users.admin2.id)).toBe(1);
      expect(await reportQueries.getUnreadReportStatusNotificationCount(users.stranger.id)).toBe(0);
      expect(await reportQueries.getUnreadReportStatusNotificationCount(users.buyer.id)).toBe(0);
      expect(await reportQueries.getReportStatusNotifications(users.admin.id, "ADMIN")).toMatchObject([
        { reportSlug: rep.slug, fromStatus: null, toStatus: "UNVERIFIED", isRead: false },
      ]);

      const eventReport = await newReport("PRIVATE", "LAPORAN_EVENT");
      const eventRecipients = await prisma.reportStatusNotification.findMany({
        where: { statusHistory: { reportId: eventReport.id, fromStatus: null } },
        select: { recipientId: true },
      });
      expect(eventRecipients.map((item: { recipientId: number }) => item.recipientId).sort((a: number, b: number) => a - b))
        .toEqual([users.admin.id, users.admin2.id, users.stranger.id].sort((a, b) => a - b));
      expect(await reportQueries.getUnreadReportStatusNotificationCount(users.stranger.id)).toBe(1);
      expect(await reportQueries.getReportStatusNotifications(users.stranger.id, "MODERATOR")).toMatchObject([
        { reportSlug: eventReport.slug, reportTitle: "Laporan baru", canOpenReport: false },
      ]);
    });

    it("admin mengubah status: pelapor dan yang membuka laporan diberi tahu, muatan hanya slug", async () => {
      const rep = await newReport("PUBLIC");
      const seen = observe([`report:${rep.slug}`, `user:${users.buyer.id}`, "reports"]);
      as("admin");
      const verify = await reports.updateReportStatusAction({ reportId: rep.id, status: "VERIFIED" });
      expect(verify.ok, JSON.stringify(verify)).toBe(true);

      expect(seen[`report:${rep.slug}`].map((e) => e.type)).toEqual(["report.status"]);
      expect(seen[`user:${users.buyer.id}`].map((e) => e.type)).toEqual(["report.status"]);
      expect(seen["reports"]).toHaveLength(1);
      expect(Object.keys(seen["reports"][0].data ?? {})).toEqual(["slug"]);

      const notification = await prisma.reportStatusNotification.findFirst({
        where: { statusHistory: { reportId: rep.id }, recipientId: users.buyer.id },
        include: { statusHistory: true },
      });
      expect(notification).toMatchObject({
        isRead: false,
        statusHistory: { fromStatus: "UNVERIFIED", toStatus: "VERIFIED" },
      });
      expect(await reportQueries.getUnreadReportStatusNotificationCount(users.buyer.id)).toBe(1);
      expect(await reportQueries.getReportStatusNotifications(users.buyer.id, "USER")).toMatchObject([
        { reportSlug: rep.slug, fromStatus: "UNVERIFIED", toStatus: "VERIFIED", isRead: false },
      ]);
      expect(await reportQueries.getReportStatusNotifications(users.seller.id, "USER")).toEqual([]);

      as("seller");
      const denied = await reports.markReportStatusNotificationReadAction({ notificationId: notification.id });
      expect(denied).toEqual({ ok: false, error: "Notifikasi tidak ditemukan" });
      expect((await prisma.reportStatusNotification.findUnique({ where: { id: notification.id } })).isRead).toBe(false);

      as("buyer");
      const marked = await reports.markReportStatusNotificationReadAction({ notificationId: notification.id });
      expect(marked.ok, JSON.stringify(marked)).toBe(true);
      expect((await prisma.reportStatusNotification.findUnique({ where: { id: notification.id } })).isRead).toBe(true);
      expect(await reportQueries.getUnreadReportStatusNotificationCount(users.buyer.id)).toBe(0);
    });

    it("dukungan dari pengguna lain: halaman laporan, admin, dan pelapor diberi tahu", async () => {
      const rep = await newReport("PUBLIC");
      as("admin");
      await reports.updateReportStatusAction({ reportId: rep.id, status: "VERIFIED" });
      const seen = observe([`report:${rep.slug}`, "reports:admin", `user:${users.buyer.id}`]);
      as("seller");
      const support = await reports.toggleSupportAction({ reportId: rep.id });
      expect(support.ok, JSON.stringify(support)).toBe(true);
      expect(seen[`report:${rep.slug}`].map((e) => e.type)).toEqual(["report.support"]);
      expect(seen["reports:admin"]).toHaveLength(1);
      expect(seen[`user:${users.buyer.id}`]).toHaveLength(1);
    });

    it("aksi laporan yang ditolak tidak menerbitkan apa pun", async () => {
      const rep = await newReport("PUBLIC");
      const seen = observe([`report:${rep.slug}`, "reports:admin"]);
      as("seller"); // bukan admin
      await expect(reports.updateReportStatusAction({ reportId: rep.id, status: "VERIFIED" })).rejects.toThrow("NEXT_REDIRECT");
      expect(seen[`report:${rep.slug}`]).toHaveLength(0);
    });
  });

  describe("otorisasi topik dengan data asli", () => {
    const lookups = () => ({
      listing: (slug: string) => prisma.listing.findUnique({ where: { slug }, select: { sellerId: true, isActive: true } }),
      report: (slug: string) => prisma.report.findUnique({ where: { slug }, select: { authorId: true, visibility: true } }),
    });

    it("laporan Private: hanya pelapor dan admin; Public: semua", async () => {
      const priv = await newReport("PRIVATE");
      const pub = await newReport("PUBLIC");
      const ask = (who: keyof typeof users, t: string) => authorize.authorizeTopics(users[who], [t], lookups());
      expect(await ask("buyer", `report:${priv.slug}`)).toContain(`report:${priv.slug}`);
      expect(await ask("admin", `report:${priv.slug}`)).toContain(`report:${priv.slug}`);
      expect(await ask("seller", `report:${priv.slug}`)).not.toContain(`report:${priv.slug}`);
      expect(await ask("stranger", `report:${priv.slug}`)).not.toContain(`report:${priv.slug}`);
      expect(await ask("seller", `report:${pub.slug}`)).toContain(`report:${pub.slug}`);
    });

    it("tawaran nonaktif hanya untuk penjual", async () => {
      const r = await newListing();
      as("seller");
      await marketplace.setListingActiveAction({ listingId: r.id, isActive: false });
      const ask = (who: keyof typeof users) => authorize.authorizeTopics(users[who], [`listing:${r.slug}`], lookups());
      expect(await ask("seller")).toContain(`listing:${r.slug}`);
      expect(await ask("buyer")).not.toContain(`listing:${r.slug}`);
      expect(await ask("admin")).not.toContain(`listing:${r.slug}`);
    });
  });

  describe("ujung ke ujung lewat WebSocket", () => {
    let server: Server;
    let realtime: ReturnType<typeof import("../src/lib/realtime/ws-server").createRealtimeServer>;
    let url: string;
    const sockets: WebSocket[] = [];

    beforeEach(async () => {
      realtime = wsModule.createRealtimeServer({
        lookups: {
          listing: (slug) => prisma.listing.findUnique({ where: { slug }, select: { sellerId: true, isActive: true } }),
          report: (slug) => prisma.report.findUnique({ where: { slug }, select: { authorId: true, visibility: true } }),
        },
      });
      server = createServer();
      server.on("upgrade", (req, socket, head) => {
        const [id, role] = String(req.headers["x-test-user"]).split(":");
        realtime.accept(req, socket, head, { id: Number(id), role: role as Role });
      });
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}${wsModule.REALTIME_WS_PATH}`;
    });
    afterEach(async () => {
      for (const s of sockets.splice(0)) s.terminate();
      realtime.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    });

    async function browser(who: keyof typeof users, topicList: string[] = []) {
      const ws = new WebSocket(url, { headers: { "x-test-user": `${users[who].id}:${users[who].role}` } });
      sockets.push(ws);
      const messages: Msg[] = [];
      ws.on("message", (raw) => messages.push(JSON.parse(raw.toString())));
      await new Promise<void>((resolve, reject) => { ws.once("open", () => resolve()); ws.once("error", reject); });
      ws.send(JSON.stringify({ op: "set", topics: topicList }));
      for (let i = 0; i < 100 && !messages.some((m) => m.type === "subscribed"); i++) await new Promise((r) => setTimeout(r, 10));
      const waitFor = async (type: string) => {
        for (let i = 0; i < 150; i++) {
          const found = messages.find((m) => m.type === type);
          if (found) return found;
          await new Promise((r) => setTimeout(r, 10));
        }
        throw new Error(`tidak menerima ${type}`);
      };
      return { messages, waitFor, types: () => messages.map((m) => m.type).filter((t) => t !== "connected" && t !== "subscribed") };
    }

    it("penjual yang membuka tab menerima pesan pembeli secara langsung; orang lain tidak", async () => {
      const r = await newListing();
      const seller = await browser("seller");
      const stranger = await browser("stranger");

      as("buyer");
      const start = await chat.startConversationAction({ listingId: r.id, text: "Halo, masih ada?" });
      if (!start.ok) throw new Error(start.error);

      const event = await seller.waitFor("chat.message");
      expect(event.data).toEqual({ conversationId: start.conversationId, slug: r.slug });
      await new Promise((res) => setTimeout(res, 100));
      expect(stranger.types()).toEqual([]);
      expect(JSON.stringify(seller.messages)).not.toContain("Halo, masih ada?"); // isi pesan tidak ikut terkirim
    });

    it("komentar baru langsung sampai ke yang sedang membuka tawaran", async () => {
      const r = await newListing();
      const viewer = await browser("stranger", [`listing:${r.slug}`]);
      as("buyer");
      await engagement.addCommentAction({ listingId: r.id, text: "Fotonya asli?" });
      expect((await viewer.waitFor("comment.changed")).data?.slug).toBe(r.slug);
    });

    it("laporan baru: admin dan daftar publik menerima; laporan Private tidak sampai ke daftar publik", async () => {
      const admin = await browser("admin", ["reports:admin", "reports"]);
      const feed = await browser("stranger", ["reports"]);

      const pub = await newReport("PUBLIC");
      expect((await admin.waitFor("report.created")).data?.slug).toBe(pub.slug);
      expect((await feed.waitFor("report.created")).data?.slug).toBe(pub.slug);

      const priv = await newReport("PRIVATE");
      await new Promise((res) => setTimeout(res, 150));
      expect(admin.messages.filter((m) => m.type === "report.created").map((m) => m.data?.slug)).toEqual([pub.slug, priv.slug]);
      expect(feed.messages.filter((m) => m.type === "report.created").map((m) => m.data?.slug)).toEqual([pub.slug]);
    });

    it("pelapor menerima pembaruan status laporannya tanpa berlangganan apa pun", async () => {
      const rep = await newReport("PRIVATE");
      const reporter = await browser("buyer"); // hanya kanal pribadi
      as("admin");
      await reports.updateReportStatusAction({ reportId: rep.id, status: "VERIFIED" });
      expect((await reporter.waitFor("report.status")).data?.slug).toBe(rep.slug);
    });
  });
});
