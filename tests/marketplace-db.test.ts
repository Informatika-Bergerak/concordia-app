import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Uji integrasi Marketplace terhadap PostgreSQL sungguhan (bukan tiruan): query, server action,
// constraint database, dan cascade. Dilewati otomatis bila MARKETPLACE_TEST_DATABASE_URL tidak diisi,
// jadi `npm test` di CI (tanpa database) tidak terpengaruh. Contoh menjalankan:
//   MARKETPLACE_TEST_DATABASE_URL=postgresql://user:pw@localhost:5432/concordia_test npx vitest run tests/marketplace-db.test.ts
// Database harus sudah memuat seluruh migrasi. Data uji memakai awalan username "mpdb_" dan dibersihkan sendiri.

const URL = process.env.MARKETPLACE_TEST_DATABASE_URL;

const h = vi.hoisted(() => ({
  current: { id: 0, role: "USER" as "USER" | "MODERATOR" | "ADMIN" },
  deleteAsset: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/cloudinary/upload", () => ({ deleteAsset: h.deleteAsset }));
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

describe.skipIf(!URL)("Marketplace (database sungguhan)", () => {
  let prisma: any;
  let actions: typeof import("../src/modules/marketplace/actions");
  let engagement: typeof import("../src/modules/marketplace/engagement-actions");
  let chat: typeof import("../src/modules/marketplace/chat-actions");
  let queries: typeof import("../src/modules/marketplace/queries");
  let filters: typeof import("../src/modules/marketplace/filters");

  const users = {} as Record<"seller" | "buyer" | "other" | "admin", { id: number; role: "USER" | "MODERATOR" | "ADMIN" }>;
  const as = (who: keyof typeof users) => {
    h.current = { ...users[who] };
  };

  const uuid = (n: number) => `123e4567-e89b-12d3-a456-4266141${String(n).padStart(5, "0")}`;
  const photoOf = (n: number) => {
    const publicId = `concordia/marketplace/${uuid(n)}`;
    return { url: `https://res.cloudinary.com/demo/image/upload/v1/${publicId}.jpg`, publicId, format: "jpg" as const, bytes: 90_000 };
  };
  let photoCounter = 1;
  const newInput = (patch: Record<string, unknown> = {}) => ({
    title: "iPhone 12 Pro Max",
    price: 8_500_000,
    category: "ELECTRONICS",
    condition: "USED",
    availability: "AVAILABLE",
    description: "Mulus, baterai 90 persen, lengkap dengan kotak.",
    location: "Kampus Bandung",
    allowCod: true,
    allowShipping: false,
    photos: [photoOf(photoCounter++)],
    ...patch,
  });

  async function createListing(patch: Record<string, unknown> = {}) {
    as("seller");
    const r = await actions.createListingAction(newInput(patch));
    if (!r.ok) throw new Error(`create gagal: ${r.error}`);
    return r;
  }

  const filtersOf = (params: Record<string, string> = {}) => filters.parseListingFilters(params);

  async function cleanup() {
    const ids = (await prisma.user.findMany({ where: { username: { startsWith: "mpdb_" } }, select: { id: true } })).map((u: any) => u.id);
    if (ids.length === 0) return;
    await prisma.listing.deleteMany({ where: { sellerId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db"));
    actions = await import("../src/modules/marketplace/actions");
    engagement = await import("../src/modules/marketplace/engagement-actions");
    chat = await import("../src/modules/marketplace/chat-actions");
    queries = await import("../src/modules/marketplace/queries");
    filters = await import("../src/modules/marketplace/filters");

    await cleanup();
    const make = async (key: keyof typeof users, role: "USER" | "MODERATOR" | "ADMIN", name: string) => {
      const u = await prisma.user.create({
        data: { username: `mpdb_${key}`, name, passwordHash: "x", role, mustChangePassword: false, jurusan: "Informatika" },
        select: { id: true },
      });
      users[key] = { id: u.id, role };
    };
    await make("seller", "USER", "Sari Penjual");
    await make("buyer", "USER", "Budi Pembeli");
    await make("other", "MODERATOR", "Olga Lain");
    await make("admin", "ADMIN", "Adi Admin");
  });

  afterAll(async () => {
    if (prisma) {
      await cleanup();
      await prisma.$disconnect();
    }
  });

  beforeEach(async () => {
    h.deleteAsset.mockReset().mockResolvedValue(undefined);
    await prisma.listing.deleteMany({ where: { seller: { username: { startsWith: "mpdb_" } } } });
  });

  describe("membuat, membaca, dan mengubah tawaran", () => {
    it("menyimpan tawaran dengan harga BigInt di atas 32-bit, penjual dari sesi, dan foto Cloudinary", async () => {
      const r = await createListing({ price: 9_200_000_000 });
      const row = await prisma.listing.findUnique({ where: { id: r.id }, include: { photos: true } });
      expect(row.price).toBe(9_200_000_000n);
      expect(row.sellerId).toBe(users.seller.id);
      expect(row.slug).toBe(r.slug);
      expect(row.viewCount).toBe(0);
      expect(row.photos).toHaveLength(1);
    });

    it("admin ditolak membuat tawaran", async () => {
      as("admin");
      await expect(actions.createListingAction(newInput())).rejects.toThrow("NEXT_REDIRECT");
      expect(await prisma.listing.count({ where: { seller: { username: { startsWith: "mpdb_" } } } })).toBe(0);
    });

    it("constraint database menolak harga di luar batas dan tanpa preferensi penjualan", async () => {
      const base = { slug: "x-abc123", title: "t", description: "d", category: "OTHER", condition: "NEW", location: "l", sellerId: users.seller.id };
      await expect(prisma.listing.create({ data: { ...base, price: 0n } })).rejects.toThrow();
      await expect(prisma.listing.create({ data: { ...base, slug: "x-abc124", price: 100_000_000_001n } })).rejects.toThrow();
      await expect(prisma.listing.create({ data: { ...base, slug: "x-abc125", price: 1000n, allowCod: false, allowShipping: false } })).rejects.toThrow();
    });

    it("hanya penjual yang dapat membuka halaman edit; mengganti foto menghapus foto lama di Cloudinary", async () => {
      const r = await createListing();
      expect(await queries.getListingForEdit(r.slug, users.buyer.id)).toBeNull();
      expect((await queries.getListingForEdit(r.slug, users.seller.id))?.listing.title).toBe("iPhone 12 Pro Max");

      const oldPhoto = (await prisma.listingPhoto.findFirst({ where: { listingId: r.id } })).publicId;
      as("seller");
      const { photos: _omit, ...rest } = newInput({ title: "Judul baru" });
      void _omit;
      const upd = await actions.updateListingAction({ ...rest, listingId: r.id, photos: [photoOf(900)] });
      expect(upd.ok).toBe(true);
      expect((await prisma.listing.findUnique({ where: { id: r.id } })).title).toBe("Judul baru");
      expect((await prisma.listingPhoto.findMany({ where: { listingId: r.id } })).map((p: any) => p.publicId)).toEqual([photoOf(900).publicId]);
      expect(h.deleteAsset).toHaveBeenCalledWith(oldPhoto);
    });

    it("beberapa foto: urutan tersimpan, sampul = pertama; ubah urutan, tambah, dan hapus tersinkron dengan Cloudinary", async () => {
      const r = await createListing({ photos: [photoOf(801), photoOf(802), photoOf(803)] });
      const urls = async () => (await queries.getListingPage(r.slug, users.seller))?.listing;
      let d = await urls();
      expect(d?.photos).toEqual([photoOf(801).url, photoOf(802).url, photoOf(803).url]);
      expect(d?.photoUrl).toBe(d?.photos[0]);

      // urutkan ulang + tambah 804 + buang 802
      const { photos: _omit, ...rest } = newInput();
      void _omit;
      as("seller");
      const upd = await actions.updateListingAction({ ...rest, listingId: r.id, photos: [photoOf(803), photoOf(801), photoOf(804)] });
      expect(upd.ok).toBe(true);
      const rows = await prisma.listingPhoto.findMany({ where: { listingId: r.id }, orderBy: { position: "asc" } });
      expect(rows.map((p: any) => [p.publicId, p.position])).toEqual([[photoOf(803).publicId, 0], [photoOf(801).publicId, 1], [photoOf(804).publicId, 2]]);
      expect(h.deleteAsset).toHaveBeenCalledTimes(1);
      expect(h.deleteAsset).toHaveBeenCalledWith(photoOf(802).publicId);

      // halaman edit menyajikan foto sesuai urutan, lengkap dengan publicId untuk dikirim kembali
      const edit = await queries.getListingForEdit(r.slug, users.seller.id);
      expect(edit?.photos.map((p) => p.publicId)).toEqual([photoOf(803).publicId, photoOf(801).publicId, photoOf(804).publicId]);
      expect(edit?.listing.photoUrl).toBe(photoOf(803).url);

      // di daftar umum yang tampil hanya sampul
      d = (await queries.getListings(filtersOf())).items.find((i) => i.id === r.id) as any;
      expect(d?.photoUrl).toBe(photoOf(803).url);
    });

    it("publicId foto milik tawaran lain tidak dapat diambil alih", async () => {
      const a = await createListing({ photos: [photoOf(811)] });
      const b = await createListing({ photos: [photoOf(812)] });
      const { photos: _omit, ...rest } = newInput();
      void _omit;
      as("seller");
      const hijack = await actions.updateListingAction({ ...rest, listingId: b.id, photos: [photoOf(812), photoOf(811)] });
      expect(hijack.ok).toBe(false);
      expect(await prisma.listingPhoto.count({ where: { listingId: a.id } })).toBe(1);
      expect(await prisma.listingPhoto.count({ where: { listingId: b.id } })).toBe(1);
    });

    it("pembeli tidak dapat mengubah, menonaktifkan, menandai terjual, atau menghapus tawaran orang lain", async () => {
      const r = await createListing();
      as("buyer");
      const { photos: _omit, ...rest } = newInput({ title: "Dibajak" });
      void _omit;
      expect((await actions.updateListingAction({ ...rest, listingId: r.id })).ok).toBe(false);
      expect((await actions.setListingActiveAction({ listingId: r.id, isActive: false })).ok).toBe(false);
      expect((await actions.setListingAvailabilityAction({ listingId: r.id, availability: "SOLD" })).ok).toBe(false);
      expect((await actions.deleteListingAction({ listingId: r.id })).ok).toBe(false);
      const row = await prisma.listing.findUnique({ where: { id: r.id } });
      expect(row).toMatchObject({ title: "iPhone 12 Pro Max", isActive: true, availability: "AVAILABLE" });
    });

    it("penjual menandai terjual dan menonaktifkan; menghapus tawaran menghapus foto, komentar, dan percakapan (cascade)", async () => {
      const r = await createListing();
      as("seller");
      expect(await actions.setListingAvailabilityAction({ listingId: r.id, availability: "SOLD" })).toMatchObject({ ok: true, availability: "SOLD" });
      expect(await actions.setListingActiveAction({ listingId: r.id, isActive: false })).toMatchObject({ ok: true, isActive: false });

      await prisma.listing.update({ where: { id: r.id }, data: { isActive: true, availability: "AVAILABLE" } });
      as("buyer");
      await engagement.addCommentAction({ listingId: r.id, text: "Masih ada?" });
      await chat.startConversationAction({ listingId: r.id, text: "Halo" });
      await engagement.setListingSavedAction({ listingId: r.id, saved: true });

      as("seller");
      expect((await actions.deleteListingAction({ listingId: r.id })).ok).toBe(true);
      const leftovers = await Promise.all([
        prisma.listingPhoto.count({ where: { listingId: r.id } }),
        prisma.listingComment.count({ where: { listingId: r.id } }),
        prisma.listingConversation.count({ where: { listingId: r.id } }),
        prisma.listingSave.count({ where: { listingId: r.id } }),
      ]);
      expect(leftovers).toEqual([0, 0, 0, 0]);
      expect(h.deleteAsset).toHaveBeenCalledTimes(1);
    });
  });

  describe("beranda: pencarian, filter, dan halaman", () => {
    beforeEach(async () => {
      await createListing({ title: "Buku Kalkulus Edisi 9", category: "BOOKS", condition: "USED", price: 50_000, location: "Kampus Dago" });
      await createListing({ title: "Laptop ASUS TUF", category: "ELECTRONICS", condition: "USED", price: 12_000_000, location: "Kopo" });
      await createListing({ title: "Sweater Hoodie Baru", category: "FASHION", condition: "NEW", price: 150_000, location: "Kampus Dago" });
    });

    it("tanpa filter menampilkan semua tawaran aktif, terbaru dulu", async () => {
      const { items } = await queries.getListings(filtersOf());
      expect(items.map((i) => i.title)).toEqual(["Sweater Hoodie Baru", "Laptop ASUS TUF", "Buku Kalkulus Edisi 9"]);
      expect(items[1].price).toBe(12_000_000);
      expect(items[0].photoUrl).toContain("res.cloudinary.com");
    });

    it("memisahkan tawaran milik pengguna dari rekomendasi dan tidak membatasi daftar milik sendiri ke halaman", async () => {
      as("other");
      await actions.createListingAction(newInput({ title: "Tawaran Moderator" }));

      const mine = await queries.getOwnListings({ ...filtersOf(), limit: 1 }, users.seller.id);
      const others = await queries.getListings({ ...filtersOf(), limit: 1 }, users.seller.id, "USER", true);

      expect(mine.map((item) => item.title)).toEqual(["Sweater Hoodie Baru", "Laptop ASUS TUF", "Buku Kalkulus Edisi 9"]);
      expect(mine.every((item) => item.isOwn)).toBe(true);
      expect(others.items.map((item) => item.title)).toEqual(["Tawaran Moderator"]);
      expect(others.hasMore).toBe(false);
    });

    it("pencarian tidak peka huruf besar dan mencakup judul, lokasi, dan keterangan", async () => {
      expect((await queries.getListings(filtersOf({ q: "kalkulus" }))).items).toHaveLength(1);
      expect((await queries.getListings(filtersOf({ q: "DAGO" }))).items).toHaveLength(2);
      expect((await queries.getListings(filtersOf({ q: "baterai 90" }))).items).toHaveLength(3);
      expect((await queries.getListings(filtersOf({ q: "tidak-ada-yang-cocok" }))).items).toHaveLength(0);
    });

    it("filter kategori, kondisi, dan rentang harga", async () => {
      expect((await queries.getListings(filtersOf({ kategori: "BOOKS" }))).items.map((i) => i.title)).toEqual(["Buku Kalkulus Edisi 9"]);
      expect((await queries.getListings(filtersOf({ kondisi: "NEW" }))).items).toHaveLength(1);
      expect((await queries.getListings(filtersOf({ min: "100000", max: "20000000" }))).items.map((i) => i.title).sort()).toEqual(["Laptop ASUS TUF", "Sweater Hoodie Baru"]);
      expect((await queries.getListings(filtersOf({ min: "100000", max: "200000" }))).items).toHaveLength(1);
    });

    it("tawaran nonaktif tidak tampil di daftar umum", async () => {
      const all = await queries.getListings(filtersOf());
      as("seller");
      await actions.setListingActiveAction({ listingId: all.items[0].id, isActive: false });
      expect((await queries.getListings(filtersOf())).items).toHaveLength(2);
    });

    it("batas halaman: hasMore menandai masih ada tawaran berikutnya", async () => {
      const first = await queries.getListings({ ...filtersOf(), limit: 2 });
      expect(first.items).toHaveLength(2);
      expect(first.hasMore).toBe(true);
      const all = await queries.getListings({ ...filtersOf(), limit: 3 });
      expect(all.hasMore).toBe(false);
    });
  });

  describe("halaman tawaran dan aturan lihat", () => {
    it("pembeli melihat tawaran aktif; nonaktif terlihat penjual dan admin; admin dapat melihat detail", async () => {
      const r = await createListing();
      expect((await queries.getListingPage(r.slug, users.buyer))?.isOwner).toBe(false);
      expect((await queries.getListingPage(r.slug, users.seller))?.isOwner).toBe(true);
      expect((await queries.getListingPage(r.slug, users.admin))?.isOwner).toBe(false);

      await prisma.listing.update({ where: { id: r.id }, data: { isActive: false } });
      expect(await queries.getListingPage(r.slug, users.buyer)).toBeNull();
      expect((await queries.getListingPage(r.slug, users.seller))?.isActive).toBe(false);
      expect((await queries.getListingPage(r.slug, users.admin))?.isActive).toBe(false);
      expect(await queries.getListingPage("slug-tidak-ada-abc123", users.buyer)).toBeNull();
    });

    it("data ke browser memuat nama dan jurusan penjual saja, tanpa id atau username", async () => {
      const r = await createListing();
      const json = JSON.stringify(await queries.getListingPage(r.slug, users.buyer));
      expect(json).toContain("Sari Penjual");
      expect(json).toContain("Informatika");
      for (const secret of ["sellerId", "passwordHash", "mpdb_seller", `"authorId"`]) expect(json).not.toContain(secret);
    });

    it("kunjungan dicatat bertambah; pembaruan tawaran tidak mengubah hitungan", async () => {
      const r = await createListing();
      await queries.recordListingView(r.id);
      await queries.recordListingView(r.id);
      expect((await prisma.listing.findUnique({ where: { id: r.id } })).viewCount).toBe(2);
      const { photos: _omit, ...rest } = newInput({ title: "Judul lain" });
      void _omit;
      as("seller");
      await actions.updateListingAction({ ...rest, listingId: r.id });
      expect((await prisma.listing.findUnique({ where: { id: r.id } })).viewCount).toBe(2);
    });
  });

  describe("simpan tawaran", () => {
    it("idempoten: simpan dua kali tetap satu baris; batal simpan menghapusnya", async () => {
      const r = await createListing();
      as("buyer");
      expect(await engagement.setListingSavedAction({ listingId: r.id, saved: true })).toMatchObject({ ok: true, saved: true });
      await engagement.setListingSavedAction({ listingId: r.id, saved: true });
      expect(await prisma.listingSave.count({ where: { listingId: r.id } })).toBe(1);
      expect((await queries.getListingPage(r.slug, users.buyer))?.saved).toBe(true);
      expect((await queries.getBuyerDashboard(users.buyer.id)).saved.map((s) => s.title)).toEqual(["iPhone 12 Pro Max"]);

      await engagement.setListingSavedAction({ listingId: r.id, saved: false });
      expect(await prisma.listingSave.count({ where: { listingId: r.id } })).toBe(0);
    });

    it("tidak dapat menyimpan tawaran nonaktif orang lain atau tawaran yang tidak ada", async () => {
      const r = await createListing();
      await prisma.listing.update({ where: { id: r.id }, data: { isActive: false } });
      as("buyer");
      expect((await engagement.setListingSavedAction({ listingId: r.id, saved: true })).ok).toBe(false);
      expect((await engagement.setListingSavedAction({ listingId: 99_999_999, saved: true })).ok).toBe(false);
    });
  });

  describe("komentar", () => {
    it("komentar dan balasan penjual tampil bersarang; hanya penjual yang dapat membalas", async () => {
      const r = await createListing();
      as("buyer");
      const c = await engagement.addCommentAction({ listingId: r.id, text: "  Apa ini masih ada?  " });
      if (!c.ok) throw new Error(c.error);

      // pembeli lain tidak boleh membalas
      as("other");
      expect((await engagement.addCommentAction({ listingId: r.id, parentId: c.id, text: "Saya juga" })).ok).toBe(false);

      as("seller");
      const reply = await engagement.addCommentAction({ listingId: r.id, parentId: c.id, text: "Masih ada, silakan." });
      expect(reply.ok).toBe(true);
      // balasan tidak dapat dibalas lagi
      if (reply.ok) expect((await engagement.addCommentAction({ listingId: r.id, parentId: reply.id, text: "x" })).ok).toBe(false);

      const page = await queries.getListingPage(r.slug, users.buyer);
      expect(page?.comments).toHaveLength(1);
      expect(page?.comments[0]).toMatchObject({ text: "Apa ini masih ada?", isOwn: true, isSeller: false });
      expect(page?.comments[0].replies[0]).toMatchObject({ text: "Masih ada, silakan.", isSeller: true, isOwn: false });
    });

    it("balasan hanya untuk komentar di tawaran yang sama", async () => {
      const a = await createListing({ title: "Tawaran A" });
      const b = await createListing({ title: "Tawaran B" });
      as("buyer");
      const c = await engagement.addCommentAction({ listingId: a.id, text: "Tanya A" });
      if (!c.ok) throw new Error(c.error);
      as("seller");
      expect((await engagement.addCommentAction({ listingId: b.id, parentId: c.id, text: "Silang" })).ok).toBe(false);
    });

    it("penulis dan penjual boleh menghapus; pihak lain tidak; balasan ikut terhapus", async () => {
      const r = await createListing();
      as("buyer");
      const c = await engagement.addCommentAction({ listingId: r.id, text: "Komentar saya" });
      if (!c.ok) throw new Error(c.error);
      as("seller");
      await engagement.addCommentAction({ listingId: r.id, parentId: c.id, text: "Balasan" });

      as("other");
      expect((await engagement.deleteCommentAction({ commentId: c.id })).ok).toBe(false);
      expect(await prisma.listingComment.count({ where: { listingId: r.id } })).toBe(2);

      as("buyer");
      expect((await engagement.deleteCommentAction({ commentId: c.id })).ok).toBe(true);
      expect(await prisma.listingComment.count({ where: { listingId: r.id } })).toBe(0);
    });

    it("komentar kosong atau melebihi batas ditolak", async () => {
      const r = await createListing();
      as("buyer");
      expect((await engagement.addCommentAction({ listingId: r.id, text: "   " })).ok).toBe(false);
      expect((await engagement.addCommentAction({ listingId: r.id, text: "a".repeat(501) })).ok).toBe(false);
    });
  });

  describe("pesan dan tawaran langsung", () => {
    it("pembeli memulai percakapan: satu percakapan per pasangan, penghitung belum-dibaca penjual naik", async () => {
      const r = await createListing();
      as("buyer");
      const first = await chat.startConversationAction({ listingId: r.id, text: "Halo, bisa COD?" });
      if (!first.ok) throw new Error(first.error);
      const second = await chat.startConversationAction({ listingId: r.id, text: "Saya tunggu ya" });
      if (!second.ok) throw new Error(second.error);

      expect(second.conversationId).toBe(first.conversationId);
      const conv = await prisma.listingConversation.findUnique({ where: { id: first.conversationId }, include: { messages: true } });
      expect(conv.messages).toHaveLength(2);
      expect(conv).toMatchObject({ buyerId: users.buyer.id, sellerUnread: 2, buyerUnread: 0 });
    });

    it("penjual sendiri, admin, dan tawaran nonaktif tidak dapat dihubungi", async () => {
      const r = await createListing();
      as("seller");
      expect((await chat.startConversationAction({ listingId: r.id, text: "Pesan ke diri sendiri" })).ok).toBe(false);
      expect((await chat.makeOfferAction({ listingId: r.id, amount: 1000 })).ok).toBe(false);
      as("admin");
      await expect(chat.startConversationAction({ listingId: r.id, text: "x" })).rejects.toThrow("NEXT_REDIRECT");

      await prisma.listing.update({ where: { id: r.id }, data: { isActive: false } });
      as("buyer");
      expect((await chat.startConversationAction({ listingId: r.id, text: "Masih ada?" })).ok).toBe(false);
    });

    it("penjual membalas, pembeli melihat; membuka percakapan menandai terbaca; bukan peserta ditolak", async () => {
      const r = await createListing();
      as("buyer");
      const start = await chat.startConversationAction({ listingId: r.id, text: "Halo" });
      if (!start.ok) throw new Error(start.error);
      const id = start.conversationId;

      as("seller");
      const before = await queries.getSellerListing(r.slug, users.seller.id);
      expect(before?.conversations[0]).toMatchObject({ partnerName: "Budi Pembeli", unread: 1, lastMessage: "Halo" });

      const view = await queries.getConversation(id, users.seller);
      expect(view?.viewerIsSeller).toBe(true);
      expect(view?.partnerName).toBe("Budi Pembeli");
      expect((await prisma.listingConversation.findUnique({ where: { id } })).sellerUnread).toBe(0);

      expect((await chat.sendMessageAction({ conversationId: id, text: "Boleh, di kampus ya" })).ok).toBe(true);
      expect((await prisma.listingConversation.findUnique({ where: { id } })).buyerUnread).toBe(1);

      const buyerView = await queries.getConversation(id, users.buyer);
      expect(buyerView?.messages.map((m) => [m.isMine, m.text])).toEqual([[true, "Halo"], [false, "Boleh, di kampus ya"]]);
      expect(buyerView?.partnerName).toBe("Sari Penjual");

      // bukan peserta
      as("other");
      expect(await queries.getConversation(id, users.other)).toBeNull();
      expect((await chat.sendMessageAction({ conversationId: id, text: "Nyelonong" })).ok).toBe(false);
      expect(await queries.getConversation(id, users.admin)).toBeNull();
    });

    it("menandai tawaran terjual mengirim notifikasi sistem ke pembeli yang sudah chat satu kali", async () => {
      const r = await createListing();
      as("buyer");
      const buyerChat = await chat.startConversationAction({ listingId: r.id, text: "Masih tersedia?" });
      if (!buyerChat.ok) throw new Error(buyerChat.error);
      as("other");
      const otherChat = await chat.startConversationAction({ listingId: r.id, text: "Bisa COD?" });
      if (!otherChat.ok) throw new Error(otherChat.error);

      as("seller");
      expect(await actions.setListingAvailabilityAction({ listingId: r.id, availability: "SOLD" })).toMatchObject({ ok: true });
      const notified = await prisma.listingConversation.findMany({
        where: { listingId: r.id },
        include: { messages: { orderBy: { createdAt: "desc" } } },
      });
      expect(notified).toHaveLength(2);
      expect(notified.every((conversation: any) => conversation.buyerUnread === 1)).toBe(true);
      expect(notified.every((conversation: any) => conversation.messages[0].isSystem && conversation.messages[0].text.includes("terjual"))).toBe(true);

      await actions.setListingAvailabilityAction({ listingId: r.id, availability: "SOLD" });
      expect(await prisma.listingMessage.count({ where: { conversation: { listingId: r.id }, isSystem: true } })).toBe(2);

      as("buyer");
      const view = await queries.getConversation(buyerChat.conversationId, users.buyer);
      const messages = view?.messages ?? [];
      expect(messages[messages.length - 1]).toMatchObject({ isSystem: true, text: "Penjual menandai tawaran ini sebagai terjual." });
    });

    it("penjual dapat mengarsipkan dan memulihkan percakapan; pesan baru pembeli mengembalikannya ke inbox", async () => {
      const r = await createListing();
      as("buyer");
      const started = await chat.startConversationAction({ listingId: r.id, text: "Halo" });
      if (!started.ok) throw new Error(started.error);

      as("seller");
      expect(await chat.setConversationArchivedAction({ conversationId: started.conversationId, archived: true })).toMatchObject({ ok: true, archived: true });
      let sellerData = await queries.getSellerListing(r.slug, users.seller.id);
      expect(sellerData?.conversations[0].archived).toBe(true);
      expect(sellerData?.conversations[0].unread).toBe(0);

      expect(await chat.setConversationArchivedAction({ conversationId: started.conversationId, archived: false })).toMatchObject({ ok: true, archived: false });
      sellerData = await queries.getSellerListing(r.slug, users.seller.id);
      expect(sellerData?.conversations[0].archived).toBe(false);

      expect(await chat.setConversationArchivedAction({ conversationId: started.conversationId, archived: true })).toMatchObject({ ok: true, archived: true });
      as("buyer");
      expect((await queries.getBuyerDashboard(users.buyer.id)).conversations[0].archived).toBe(false);
      expect((await chat.sendMessageAction({ conversationId: started.conversationId, text: "Masih tersedia?" })).ok).toBe(true);

      as("seller");
      sellerData = await queries.getSellerListing(r.slug, users.seller.id);
      expect(sellerData?.conversations[0]).toMatchObject({ archived: false, unread: 1, lastMessage: "Masih tersedia?" });
      as("other");
      expect((await chat.setConversationArchivedAction({ conversationId: started.conversationId, archived: true })).ok).toBe(false);
    });

    it("tawaran harga tersimpan sebagai OFFER, tampil di riwayat pembeli, insight, dan obrolan yang perlu dijawab", async () => {
      const r = await createListing({ price: 5_000_000 });
      as("buyer");
      const offer = await chat.makeOfferAction({ listingId: r.id, amount: 4_500_000 });
      if (!offer.ok) throw new Error(offer.error);

      const msg = await prisma.listingMessage.findFirst({ where: { conversationId: offer.conversationId } });
      expect(msg).toMatchObject({ kind: "OFFER", offerAmount: 4_500_000n, text: null });

      const buyer = await queries.getBuyerDashboard(users.buyer.id);
      expect(buyer.offers[0]).toMatchObject({ amount: 4_500_000, askingPrice: 5_000_000, title: "iPhone 12 Pro Max" });
      expect(buyer.conversations[0].lastMessage).toBe("Tawaran Rp. 4.500.000");

      const seller = await queries.getSellerDashboard(users.seller.id);
      expect(seller.insight.directOffers).toBe(1);
      expect(seller.stats.pendingChats).toBe(1);

      // penjual membalas -> tidak lagi menunggu jawaban
      as("seller");
      await chat.sendMessageAction({ conversationId: offer.conversationId, text: "Boleh 4,8 juta" });
      expect((await queries.getSellerDashboard(users.seller.id)).stats.pendingChats).toBe(0);
    });

    it("tawaran ditolak untuk barang terjual dan untuk nominal tidak valid", async () => {
      const r = await createListing();
      as("seller");
      await actions.setListingAvailabilityAction({ listingId: r.id, availability: "SOLD" });
      as("buyer");
      expect(await chat.makeOfferAction({ listingId: r.id, amount: 1000 })).toMatchObject({ ok: false, error: "Barang ini sudah terjual" });
      await prisma.listing.update({ where: { id: r.id }, data: { availability: "AVAILABLE" } });
      for (const amount of [0, -5, 1.5, 100_000_000_001]) expect((await chat.makeOfferAction({ listingId: r.id, amount })).ok, String(amount)).toBe(false);
    });

    it("constraint database: pesan teks wajib bertekst, tawaran wajib bernominal", async () => {
      const r = await createListing();
      as("buyer");
      const start = await chat.startConversationAction({ listingId: r.id, text: "Halo" });
      if (!start.ok) throw new Error(start.error);
      const base = { conversationId: start.conversationId, senderId: users.buyer.id };
      await expect(prisma.listingMessage.create({ data: { ...base, kind: "TEXT", text: null } })).rejects.toThrow();
      await expect(prisma.listingMessage.create({ data: { ...base, kind: "OFFER", offerAmount: null } })).rejects.toThrow();
      await expect(prisma.listingMessage.create({ data: { ...base, kind: "OFFER", offerAmount: 0n } })).rejects.toThrow();
      await expect(prisma.listingMessage.create({ data: { ...base, kind: "TEXT", text: "x", offerAmount: 5n } })).rejects.toThrow();
    });

    it("halaman pesan/baru: mengarahkan ke percakapan yang ada, selain itu percakapan kosong", async () => {
      const r = await createListing();
      const draft = await queries.getNewConversation(r.slug, users.buyer);
      expect(draft?.kind).toBe("draft");
      expect(await queries.getNewConversation(r.slug, users.seller)).toBeNull();
      expect(await queries.getNewConversation(r.slug, users.admin)).toBeNull();

      as("buyer");
      const start = await chat.startConversationAction({ listingId: r.id, text: "Halo" });
      if (!start.ok) throw new Error(start.error);
      expect(await queries.getNewConversation(r.slug, users.buyer)).toEqual({ kind: "existing", conversationId: start.conversationId });
    });
  });

  describe("riwayat dilihat", () => {
    const recentOf = async (who: keyof typeof users) => (await queries.getBuyerDashboard(users[who].id)).recent;

    it("satu baris per pasangan; melihat ulang menaikkan ke paling atas; hitungan kunjungan bertambah", async () => {
      const a = await createListing({ title: "Barang A" });
      const b = await createListing({ title: "Barang B" });
      await queries.recordListingView(a.id, users.buyer.id);
      await new Promise((r) => setTimeout(r, 5));
      await queries.recordListingView(b.id, users.buyer.id);
      expect((await recentOf("buyer")).map((r) => r.title)).toEqual(["Barang B", "Barang A"]);

      await new Promise((r) => setTimeout(r, 5));
      await queries.recordListingView(a.id, users.buyer.id);
      expect((await recentOf("buyer")).map((r) => r.title)).toEqual(["Barang A", "Barang B"]);
      expect(await prisma.listingRecentView.count({ where: { userId: users.buyer.id } })).toBe(2);
      expect((await prisma.listing.findUnique({ where: { id: a.id } })).viewCount).toBe(2);
    });

    it("tanpa pengguna (hanya hitungan) tidak membuat riwayat; riwayat bersifat pribadi", async () => {
      const a = await createListing();
      await queries.recordListingView(a.id);
      await queries.recordListingView(a.id, users.buyer.id);
      expect(await prisma.listingRecentView.count({ where: { listingId: a.id } })).toBe(1);
      expect(await recentOf("other")).toEqual([]);
      expect(await recentOf("seller")).toEqual([]);
    });

    it("isi riwayat: sampul, harga, ketersediaan; tawaran nonaktif disembunyikan dan terhapus bersama tawarannya", async () => {
      const a = await createListing({ title: "Barang Aktif", price: 75_000 });
      const b = await createListing({ title: "Barang Mati" });
      await queries.recordListingView(a.id, users.buyer.id);
      await queries.recordListingView(b.id, users.buyer.id);
      expect((await recentOf("buyer")).map((r) => r.title).sort()).toEqual(["Barang Aktif", "Barang Mati"]);

      await prisma.listing.update({ where: { id: b.id }, data: { isActive: false } });
      const recent = await recentOf("buyer");
      expect(recent.map((r) => r.title)).toEqual(["Barang Aktif"]);
      expect(recent[0]).toMatchObject({ price: 75_000, availability: "AVAILABLE" });
      expect(recent[0].photoUrl).toContain("res.cloudinary.com");

      await prisma.listing.delete({ where: { id: a.id } });
      expect(await prisma.listingRecentView.count({ where: { userId: users.buyer.id, listingId: a.id } })).toBe(0);
    });

    it("dibatasi 100 per pengguna: yang terlama dibuang, yang lain tidak tersentuh", async () => {
      const base = { description: "d", category: "OTHER", condition: "NEW", location: "l", sellerId: users.seller.id, price: 1000n, allowCod: true, allowShipping: false } as const;
      await prisma.listing.createMany({ data: Array.from({ length: 101 }, (_, i) => ({ ...base, slug: `bulk-${i}-abc123`, title: `Bulk ${i}` })) });
      const ids = (await prisma.listing.findMany({ where: { slug: { startsWith: "bulk-" }, sellerId: users.seller.id }, orderBy: { id: "asc" }, select: { id: true } })).map((l: any) => l.id);
      expect(ids).toHaveLength(101);
      const t0 = Date.now() - 1_000_000;
      await prisma.listingRecentView.createMany({ data: ids.slice(0, 100).map((listingId: number, i: number) => ({ userId: users.buyer.id, listingId, viewedAt: new Date(t0 + i * 1000) })) });
      await prisma.listingRecentView.create({ data: { userId: users.other.id, listingId: ids[0] } });

      await queries.recordListingView(ids[100], users.buyer.id);

      const rows = await prisma.listingRecentView.findMany({ where: { userId: users.buyer.id } });
      expect(rows).toHaveLength(100);
      expect(rows.map((r: any) => r.listingId)).not.toContain(ids[0]); // yang terlama keluar
      expect(rows.map((r: any) => r.listingId)).toContain(ids[100]); // yang baru masuk
      expect(await prisma.listingRecentView.count({ where: { userId: users.other.id } })).toBe(1);
    });

    it("hapus satu dan hapus semua hanya menyentuh riwayat milik sendiri", async () => {
      const a = await createListing({ title: "Barang A" });
      const b = await createListing({ title: "Barang B" });
      for (const who of ["buyer", "other"] as const) {
        await queries.recordListingView(a.id, users[who].id);
        await queries.recordListingView(b.id, users[who].id);
      }

      as("buyer");
      expect((await engagement.removeRecentViewAction({ listingId: a.id })).ok).toBe(true);
      expect((await recentOf("buyer")).map((r) => r.title)).toEqual(["Barang B"]);
      expect(await recentOf("other")).toHaveLength(2);

      expect((await engagement.clearRecentViewsAction()).ok).toBe(true);
      expect(await recentOf("buyer")).toEqual([]);
      expect(await recentOf("other")).toHaveLength(2);
    });

    it("masukan tidak valid ditolak dan admin tidak dapat memakainya", async () => {
      as("buyer");
      for (const bad of [{}, { listingId: 0 }, { listingId: -3 }, { listingId: 1.5 }, { listingId: "1" }, null]) {
        expect((await engagement.removeRecentViewAction(bad)).ok, JSON.stringify(bad)).toBe(false);
      }
      as("admin");
      await expect(engagement.clearRecentViewsAction()).rejects.toThrow("NEXT_REDIRECT");
      await expect(engagement.removeRecentViewAction({ listingId: 1 })).rejects.toThrow("NEXT_REDIRECT");
    });
  });

  describe("Menu Jual", () => {
    it("statistik dan insight dihitung dari data nyata; hanya milik penjual itu", async () => {
      const a = await createListing({ title: "Aktif" });
      const b = await createListing({ title: "Terjual", availability: "SOLD" });
      const c = await createListing({ title: "Nonaktif" });
      await prisma.listing.update({ where: { id: c.id }, data: { isActive: false } });
      await queries.recordListingView(a.id);
      await queries.recordListingView(b.id);
      await queries.recordListingView(b.id);
      as("buyer");
      await engagement.setListingSavedAction({ listingId: a.id, saved: true });

      const dash = await queries.getSellerDashboard(users.seller.id);
      expect(dash.listings.map((l) => l.title).sort()).toEqual(["Aktif", "Nonaktif", "Terjual"]);
      expect(dash.stats).toMatchObject({ activeCount: 1, soldCount: 1, inactiveCount: 1, totalSales: 1, pendingChats: 0 });
      expect(dash.insight).toEqual({ views: 3, directOffers: 0, saved: 1 });
      expect(dash.listings.find((l) => l.title === "Terjual")?.views).toBe(2);

      expect((await queries.getSellerDashboard(users.buyer.id)).listings).toHaveLength(0);
      expect(await queries.getSellerListing(a.slug, users.buyer.id)).toBeNull();
    });
  });
});
