import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* eslint-disable @typescript-eslint/no-explicit-any */
// Server action diuji dengan database tiruan di memori; yang diperiksa adalah logika aksinya:
// siapa boleh apa, apa yang disimpan, dan efek sampingnya (revalidate, hapus foto di Cloudinary).

const h = vi.hoisted(() => {
  const state = { listings: [] as any[], photos: [] as any[], nextId: 1, createFailures: 0 };
  const conflict = () => Object.assign(new Error("duplikat"), { code: "P2002" });
  const missing = () => Object.assign(new Error("tidak ada"), { code: "P2025" });

  const db: any = {
    listing: {
      create: vi.fn(async ({ data }: any) => {
        if (state.createFailures > 0) {
          state.createFailures--;
          throw conflict();
        }
        const id = state.nextId++;
        const { photos, ...rest } = data;
        state.listings.push({ id, isActive: true, ...rest });
        if (photos?.create) state.photos.push({ listingId: id, ...photos.create });
        return { id, slug: rest.slug };
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        const l = state.listings.find((x) => x.id === where.id);
        if (!l) return null;
        return { ...l, photos: state.photos.filter((p) => p.listingId === l.id).map((p) => ({ publicId: p.publicId })) };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const l = state.listings.find((x) => x.id === where.id);
        if (!l) throw missing();
        Object.assign(l, data);
        return l;
      }),
      delete: vi.fn(async ({ where }: any) => {
        const i = state.listings.findIndex((x) => x.id === where.id);
        if (i < 0) throw missing();
        state.listings.splice(i, 1);
        state.photos = state.photos.filter((p) => p.listingId !== where.id);
      }),
    },
    listingPhoto: {
      deleteMany: vi.fn(async ({ where }: any) => {
        state.photos = state.photos.filter((p) => p.listingId !== where.listingId);
      }),
      create: vi.fn(async ({ data }: any) => {
        state.photos.push({ ...data });
      }),
    },
    $transaction: vi.fn(async (fn: any) => fn(db)),
  };
  return { state, db, requireRole: vi.fn(), revalidatePath: vi.fn(), deleteAsset: vi.fn() };
});

vi.mock("next/cache", () => ({ revalidatePath: h.revalidatePath }));
vi.mock("@/lib/auth/guards", () => ({ requireRole: h.requireRole }));
vi.mock("@/lib/db", () => ({ prisma: h.db }));
vi.mock("@/lib/cloudinary/upload", () => ({ deleteAsset: h.deleteAsset }));

import {
  createListingAction,
  deleteListingAction,
  setListingActiveAction,
  updateListingAction,
} from "../src/modules/marketplace/actions";

const uuid = (n: number) => `123e4567-e89b-12d3-a456-4266141740${String(n).padStart(2, "0")}`;
const photoOf = (n: number, cloud = "demo") => {
  const publicId = `concordia/marketplace/${uuid(n)}`;
  return { url: `https://res.cloudinary.com/${cloud}/image/upload/v1/${publicId}.jpg`, publicId, format: "jpg" as const, bytes: 90_000 };
};

const input = {
  title: "iPhone 12 Pro Max",
  price: 8_500_000,
  category: "ELECTRONICS",
  condition: "USED",
  availability: "AVAILABLE",
  description: "Mulus, baterai 90 persen, lengkap dengan kotak.",
  location: "Kampus Bandung",
  allowCod: true,
  allowShipping: false,
  photo: photoOf(1),
};

const seller = { id: 7, role: "USER" as const };
const asUser = (user: { id: number; role: "USER" | "MODERATOR" | "ADMIN" }) => h.requireRole.mockResolvedValue({ user });

/** Menanam satu tawaran milik penjual 7 dengan satu foto. */
function seed(overrides: Record<string, unknown> = {}) {
  const id = h.state.nextId++;
  h.state.listings.push({ id, slug: "iphone-12-k3x9ab", sellerId: 7, isActive: true, title: "Lama", price: 1000n, ...overrides });
  h.state.photos.push({ listingId: id, ...photoOf(50) });
  return id;
}

beforeEach(() => {
  h.state.listings = [];
  h.state.photos = [];
  h.state.nextId = 1;
  h.state.createFailures = 0;
  vi.clearAllMocks();
  h.deleteAsset.mockResolvedValue(undefined);
  asUser(seller);
  delete process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
});

describe("createListingAction", () => {
  it("hanya untuk mahasiswa, dosen, dan moderator (admin tidak termasuk)", async () => {
    await createListingAction(input);
    expect(h.requireRole).toHaveBeenCalledWith(["USER", "MODERATOR"]);
  });

  it("admin ditolak oleh requireRole dan tidak ada yang tersimpan", async () => {
    h.requireRole.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(createListingAction(input)).rejects.toThrow("NEXT_REDIRECT");
    expect(h.state.listings).toHaveLength(0);
  });

  it("menyimpan tawaran dengan penjual dari sesi, slug acak, harga bigint, dan foto", async () => {
    const r = await createListingAction({ ...input, price: 9_200_000_000 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.slug).toMatch(/^iphone-12-pro-max-[a-z0-9]{6}$/);

    const [row] = h.state.listings;
    expect(row.sellerId).toBe(7);
    expect(row.price).toBe(9_200_000_000n);
    expect(row.category).toBe("ELECTRONICS");
    expect(h.state.photos).toHaveLength(1);
    expect(h.state.photos[0].publicId).toBe(input.photo.publicId);
  });

  it("memicu revalidate daftar, detail, dan Menu Jual", async () => {
    const r = await createListingAction(input);
    if (!r.ok) throw new Error("gagal");
    const paths = h.revalidatePath.mock.calls.map((c) => c[0]);
    expect(paths).toEqual(expect.arrayContaining(["/marketplace", `/marketplace/${r.slug}`, "/marketplace/jual", `/marketplace/jual/${r.slug}`]));
  });

  it("mengabaikan sellerId, slug, id, dan isActive kiriman browser", async () => {
    await createListingAction({ ...input, sellerId: 99, slug: "diretas", id: 1, isActive: false });
    const [row] = h.state.listings;
    expect(row.sellerId).toBe(7);
    expect(row.slug).not.toBe("diretas");
    expect(row.isActive).toBe(true);
  });

  it("input tidak valid: pesan dan kolom salah dikembalikan, tidak ada yang tersimpan", async () => {
    const r = await createListingAction({ ...input, title: "ab", price: 0 });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.fieldErrors ?? {})).toEqual(expect.arrayContaining(["title", "price"]));
    expect(h.state.listings).toHaveLength(0);
    expect(h.db.listing.create).not.toHaveBeenCalled();
  });

  it("tanpa preferensi penjualan dilaporkan pada 'preference'", async () => {
    const r = await createListingAction({ ...input, allowCod: false, allowShipping: false });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors?.preference).toBeTruthy();
  });

  it("foto wajib saat membuat", async () => {
    const { photo: _omit, ...withoutPhoto } = input;
    void _omit;
    const r = await createListingAction(withoutPhoto);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors?.photo).toBeTruthy();
    expect(h.state.listings).toHaveLength(0);
  });

  it("foto dari akun Cloudinary lain ditolak bila nama cloud dikonfigurasi", async () => {
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME = "demo";
    const r = await createListingAction({ ...input, photo: photoOf(1, "orang-lain") });
    expect(r).toMatchObject({ ok: false, error: "Foto tidak valid" });
    expect(h.state.listings).toHaveLength(0);
    expect((await createListingAction({ ...input, photo: photoOf(2, "demo") })).ok).toBe(true);
  });

  it("slug bentrok: mencoba lagi sampai berhasil", async () => {
    h.state.createFailures = 2;
    const r = await createListingAction(input);
    expect(r.ok).toBe(true);
    expect(h.db.listing.create).toHaveBeenCalledTimes(3);
  });

  it("slug terus bentrok: berhenti setelah tiga percobaan dengan pesan umum", async () => {
    h.state.createFailures = 3;
    const r = await createListingAction(input);
    expect(r).toMatchObject({ ok: false, error: "Gagal menyimpan tawaran, coba lagi" });
    expect(h.db.listing.create).toHaveBeenCalledTimes(3);
  });

  it("kesalahan database lain tidak diulang dan tidak membocorkan detailnya", async () => {
    h.db.listing.create.mockRejectedValueOnce(new Error("connection refused 10.0.0.5"));
    const r = await createListingAction(input);
    expect(r).toMatchObject({ ok: false, error: "Gagal menyimpan tawaran, coba lagi" });
    expect(JSON.stringify(r)).not.toContain("10.0.0.5");
    expect(h.db.listing.create).toHaveBeenCalledTimes(1);
  });
});

describe("updateListingAction", () => {
  const update = (id: number, patch: Record<string, unknown> = {}) => {
    const { photo: _omit, ...rest } = input;
    void _omit;
    return updateListingAction({ ...rest, listingId: id, ...patch });
  };

  it("penjual mengubah isian; slug dan foto tidak berubah", async () => {
    const id = seed();
    const r = await update(id, { title: "Judul baru", price: 9_200_000_000 });
    expect(r).toMatchObject({ ok: true, id, slug: "iphone-12-k3x9ab" });
    const row = h.state.listings[0];
    expect(row.title).toBe("Judul baru");
    expect(row.price).toBe(9_200_000_000n);
    expect(row.slug).toBe("iphone-12-k3x9ab");
    expect(h.state.photos).toHaveLength(1);
    expect(h.deleteAsset).not.toHaveBeenCalled();
  });

  it("mengganti foto: foto lama dihapus dari database dan Cloudinary", async () => {
    const id = seed();
    const r = await update(id, { photo: photoOf(2) });
    expect(r.ok).toBe(true);
    expect(h.state.photos.map((p) => p.publicId)).toEqual([photoOf(2).publicId]);
    expect(h.deleteAsset).toHaveBeenCalledWith(photoOf(50).publicId);
    expect(h.deleteAsset).toHaveBeenCalledTimes(1);
  });

  it("mengirim ulang foto yang sama tidak menghapus berkasnya di Cloudinary", async () => {
    const id = seed();
    await update(id, { photo: photoOf(50) });
    expect(h.deleteAsset).not.toHaveBeenCalled();
  });

  it("foto tidak boleh dihapus (null ditolak)", async () => {
    const id = seed();
    const r = await update(id, { photo: null });
    expect(r.ok).toBe(false);
    expect(h.state.photos).toHaveLength(1);
  });

  it("penjual lain ditolak dan tawaran tidak berubah", async () => {
    const id = seed();
    asUser({ id: 8, role: "USER" });
    const r = await update(id, { title: "Dibajak" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("penjual");
    expect(h.state.listings[0].title).toBe("Lama");
    expect(h.db.$transaction).not.toHaveBeenCalled();
  });

  it("tawaran nonaktif milik orang lain tidak dibedakan dari yang tidak ada", async () => {
    const id = seed({ isActive: false });
    asUser({ id: 8, role: "MODERATOR" });
    expect(await update(id)).toMatchObject({ ok: false, error: "Tawaran tidak ditemukan" });
  });

  it("admin tetap ditolak walau lolos requireRole dan id-nya sama dengan penjual", async () => {
    const id = seed();
    asUser({ id: 7, role: "ADMIN" });
    const r = await update(id, { title: "Dibajak" });
    expect(r.ok).toBe(false);
    expect(h.state.listings[0].title).toBe("Lama");
  });

  it("tawaran tidak ada", async () => {
    expect(await update(999)).toMatchObject({ ok: false, error: "Tawaran tidak ditemukan" });
  });

  it("listingId dan isian divalidasi", async () => {
    const id = seed();
    expect((await update(0)).ok).toBe(false);
    expect((await update(id, { price: MAX_PRICE_PLUS })).ok).toBe(false);
    expect((await update(id, { allowCod: false, allowShipping: false })).ok).toBe(false);
    expect(h.state.listings[0].title).toBe("Lama");
  });

  it("foto dari akun Cloudinary lain ditolak", async () => {
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME = "demo";
    const id = seed();
    expect(await update(id, { photo: photoOf(2, "orang-lain") })).toMatchObject({ ok: false, error: "Foto tidak valid" });
    expect(h.state.photos.map((p) => p.publicId)).toEqual([photoOf(50).publicId]);
  });

  it("gagal menghapus foto lama di Cloudinary tidak menggagalkan perubahan", async () => {
    const id = seed();
    h.deleteAsset.mockRejectedValue(new Error("cloudinary mati"));
    expect((await update(id, { photo: photoOf(2) })).ok).toBe(true);
    expect(h.state.photos.map((p) => p.publicId)).toEqual([photoOf(2).publicId]);
  });

  it("tawaran terhapus di tengah proses dilaporkan sebagai tidak ditemukan", async () => {
    const id = seed();
    h.db.$transaction.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "P2025" }));
    expect(await update(id)).toMatchObject({ ok: false, error: "Tawaran tidak ditemukan" });
  });
});

describe("setListingActiveAction", () => {
  it("penjual menonaktifkan dan mengaktifkan kembali", async () => {
    const id = seed();
    expect(await setListingActiveAction({ listingId: id, isActive: false })).toMatchObject({ ok: true, isActive: false });
    expect(h.state.listings[0].isActive).toBe(false);
    expect(await setListingActiveAction({ listingId: id, isActive: true })).toMatchObject({ ok: true, isActive: true });
    expect(h.state.listings[0].isActive).toBe(true);
  });

  it("memicu revalidate", async () => {
    const id = seed();
    await setListingActiveAction({ listingId: id, isActive: false });
    expect(h.revalidatePath).toHaveBeenCalledWith("/marketplace");
    expect(h.revalidatePath).toHaveBeenCalledWith("/marketplace/jual/iphone-12-k3x9ab");
  });

  it("bukan penjual ditolak dan status tidak berubah", async () => {
    const id = seed();
    asUser({ id: 8, role: "USER" });
    expect((await setListingActiveAction({ listingId: id, isActive: false })).ok).toBe(false);
    expect(h.state.listings[0].isActive).toBe(true);
  });

  it("admin ditolak", async () => {
    const id = seed();
    asUser({ id: 7, role: "ADMIN" });
    expect((await setListingActiveAction({ listingId: id, isActive: false })).ok).toBe(false);
    expect(h.state.listings[0].isActive).toBe(true);
  });

  it("input tidak valid atau tawaran tidak ada", async () => {
    expect((await setListingActiveAction({ listingId: 1, isActive: "false" })).ok).toBe(false);
    expect((await setListingActiveAction({ listingId: 0, isActive: true })).ok).toBe(false);
    expect(await setListingActiveAction({ listingId: 404, isActive: true })).toMatchObject({ ok: false, error: "Tawaran tidak ditemukan" });
  });
});

describe("deleteListingAction", () => {
  it("penjual menghapus tawaran beserta foto di database dan Cloudinary", async () => {
    const id = seed();
    expect(await deleteListingAction({ listingId: id })).toEqual({ ok: true });
    expect(h.state.listings).toHaveLength(0);
    expect(h.state.photos).toHaveLength(0);
    expect(h.deleteAsset).toHaveBeenCalledWith(photoOf(50).publicId);
  });

  it("bukan penjual ditolak; tawaran dan foto tetap ada", async () => {
    const id = seed();
    asUser({ id: 8, role: "MODERATOR" });
    expect((await deleteListingAction({ listingId: id })).ok).toBe(false);
    expect(h.state.listings).toHaveLength(1);
    expect(h.deleteAsset).not.toHaveBeenCalled();
  });

  it("admin ditolak", async () => {
    const id = seed();
    asUser({ id: 7, role: "ADMIN" });
    expect((await deleteListingAction({ listingId: id })).ok).toBe(false);
    expect(h.state.listings).toHaveLength(1);
  });

  it("tawaran tidak ada atau input tidak valid", async () => {
    expect(await deleteListingAction({ listingId: 404 })).toMatchObject({ ok: false, error: "Tawaran tidak ditemukan" });
    expect((await deleteListingAction({ listingId: -1 })).ok).toBe(false);
    expect((await deleteListingAction({})).ok).toBe(false);
  });

  it("gagal menghapus berkas di Cloudinary tidak menggagalkan penghapusan", async () => {
    const id = seed();
    h.deleteAsset.mockRejectedValue(new Error("cloudinary mati"));
    expect((await deleteListingAction({ listingId: id })).ok).toBe(true);
    expect(h.state.listings).toHaveLength(0);
  });

  it("kegagalan database tidak menghapus berkas di Cloudinary", async () => {
    const id = seed();
    h.db.listing.delete.mockRejectedValueOnce(new Error("db mati"));
    expect(await deleteListingAction({ listingId: id })).toMatchObject({ ok: false, error: "Gagal menghapus tawaran, coba lagi" });
    expect(h.deleteAsset).not.toHaveBeenCalled();
    expect(h.state.listings).toHaveLength(1);
  });

  it("dihapus bersamaan oleh proses lain dilaporkan sebagai tidak ditemukan", async () => {
    const id = seed();
    h.db.listing.delete.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "P2025" }));
    expect(await deleteListingAction({ listingId: id })).toMatchObject({ ok: false, error: "Tawaran tidak ditemukan" });
  });
});

const MAX_PRICE_PLUS = 100_000_000_001;
