import { afterEach, describe, expect, it } from "vitest";
import { hub, type RealtimeEvent } from "../src/lib/realtime/hub";
import { emitChatEvent, emitCommentEvent, emitListingEvent, emitListingSaved } from "../src/modules/marketplace/realtime";
import { emitForumReportEvent, emitReportEvent } from "../src/modules/report/realtime";

const unsubs: (() => void)[] = [];
/** Satu pengamat per topik, agar terlihat topik mana yang menerima. */
function observe(topicList: string[]) {
  const seen: Record<string, RealtimeEvent[]> = {};
  for (const topic of topicList) {
    seen[topic] = [];
    unsubs.push(hub.subscribe([topic], (e) => seen[topic].push(e)));
  }
  return seen;
}
afterEach(() => { while (unsubs.length) unsubs.pop()!(); });

describe("penerbit Marketplace", () => {
  const listing = { slug: "iphone-aaa111", sellerId: 7 };

  it("tawaran dibuat/diubah: beranda, halaman tawaran, dan penjual diberi tahu; pembeli lain tidak", () => {
    const seen = observe(["marketplace", "listing:iphone-aaa111", "user:7", "user:5"]);
    emitListingEvent(listing, "updated");
    expect(seen["marketplace"][0]).toMatchObject({ type: "listing.updated", data: { slug: "iphone-aaa111" } });
    expect(seen["listing:iphone-aaa111"]).toHaveLength(1);
    expect(seen["user:7"]).toHaveLength(1);
    expect(seen["user:5"]).toHaveLength(0);
  });

  it("tawaran baru belum punya halaman: tetap sampai ke beranda dan penjual", () => {
    const seen = observe(["marketplace", "user:7"]);
    emitListingEvent(listing, "created");
    expect(seen["marketplace"][0].type).toBe("listing.created");
    expect(seen["user:7"]).toHaveLength(1);
  });

  it("simpan hanya sampai ke penjual, bukan ke beranda atau halaman tawaran", () => {
    const seen = observe(["marketplace", "listing:iphone-aaa111", "user:7"]);
    emitListingSaved(listing);
    expect(seen["user:7"][0].type).toBe("listing.saved");
    expect(seen["marketplace"]).toHaveLength(0);
    expect(seen["listing:iphone-aaa111"]).toHaveLength(0);
  });

  it("komentar sampai ke yang membuka tawaran dan penjual, bukan ke beranda", () => {
    const seen = observe(["marketplace", "listing:iphone-aaa111", "user:7"]);
    emitCommentEvent(listing);
    expect(seen["listing:iphone-aaa111"][0].type).toBe("comment.changed");
    expect(seen["user:7"]).toHaveLength(1);
    expect(seen["marketplace"]).toHaveLength(0);
  });

  it("pesan chat hanya untuk pembeli dan penjual percakapan itu, dengan id percakapan", () => {
    const seen = observe(["user:5", "user:7", "user:99"]);
    emitChatEvent({ id: 12, buyerId: 5, sellerId: 7, slug: "iphone-aaa111" });
    expect(seen["user:5"][0]).toMatchObject({ type: "chat.message", data: { conversationId: 12, slug: "iphone-aaa111" } });
    expect(seen["user:7"]).toHaveLength(1);
    expect(seen["user:99"]).toHaveLength(0);
  });

  it("muatan tidak pernah memuat isi pesan, harga, atau identitas pengguna", () => {
    const all = observe(["marketplace", "listing:iphone-aaa111", "user:5", "user:7"]);
    emitListingEvent(listing, "updated");
    emitCommentEvent(listing);
    emitChatEvent({ id: 12, buyerId: 5, sellerId: 7, slug: "iphone-aaa111" });
    const keys = new Set(Object.values(all).flat().flatMap((e) => Object.keys(e.data ?? {})));
    expect([...keys].sort()).toEqual(["conversationId", "slug"]);
  });
});

describe("penerbit laporan", () => {
  const base = { slug: "jalan-rusak-aaa111", authorId: 7 };

  it("laporan Public: admin, pelapor, halaman laporan, dan daftar publik diberi tahu", () => {
    const seen = observe(["reports:admin", "report:jalan-rusak-aaa111", "user:7", "reports"]);
    emitReportEvent({ ...base, visibility: "PUBLIC" }, "created");
    for (const topic of Object.keys(seen)) expect(seen[topic], topic).toHaveLength(1);
    expect(seen["reports"][0]).toMatchObject({ type: "report.created", data: { slug: "jalan-rusak-aaa111" } });
  });

  it("laporan grup atau event dapat memberi tahu moderator tanpa membuka kanal publik tambahan", () => {
    const seen = observe(["reports:admin", "reports:moderators", "reports", "user:7"]);
    emitReportEvent({ ...base, visibility: "PRIVATE" }, "created", true);
    expect(seen["reports:admin"]).toHaveLength(1);
    expect(seen["reports:moderators"]).toHaveLength(1);
    expect(seen["reports"]).toHaveLength(0);
    expect(seen["user:7"]).toHaveLength(1);
  });

  it("laporan Anonymous juga masuk daftar publik; Private TIDAK pernah", () => {
    const seen = observe(["reports", "reports:admin", "user:7"]);
    emitReportEvent({ ...base, visibility: "ANONYMOUS" }, "status");
    expect(seen["reports"]).toHaveLength(1);
    emitReportEvent({ ...base, visibility: "PRIVATE" }, "status");
    expect(seen["reports"]).toHaveLength(1); // tetap satu
    expect(seen["reports:admin"]).toHaveLength(2);
    expect(seen["user:7"]).toHaveLength(2);
  });

  it("laporan konten forum: antrean admin, moderator, dan pelapor", () => {
    const seen = observe(["reports", "reports:admin", "reports:moderators", "user:7", "user:8"]);
    emitForumReportEvent({ slug: "laporan-konten-forum-aaa111", authorId: 7 });
    expect(seen["reports:admin"]).toHaveLength(1);
    expect(seen["reports:moderators"]).toHaveLength(1);
    expect(seen["user:7"]).toHaveLength(1);
    expect(seen["reports"]).toHaveLength(0);
    expect(seen["user:8"]).toHaveLength(0);
  });

  it("muatan hanya berisi slug: tanpa judul, isi, atau identitas pelapor", () => {
    const seen = observe(["reports:admin"]);
    emitReportEvent({ ...base, visibility: "PUBLIC" }, "support");
    expect(Object.keys(seen["reports:admin"][0].data ?? {})).toEqual(["slug"]);
    expect(JSON.stringify(seen["reports:admin"][0])).not.toMatch(/authorId|"7"/);
  });
});
