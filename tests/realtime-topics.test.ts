import { describe, expect, it } from "vitest";
import { authorizeTopics, type TopicLookups } from "../src/lib/realtime/authorize";
import { MAX_TOPICS, parseTopic, topics } from "../src/lib/realtime/topics";

describe("parseTopic", () => {
  it("mengenali topik yang diizinkan diminta browser", () => {
    expect(parseTopic("marketplace")).toEqual({ kind: "marketplace" });
    expect(parseTopic("reports")).toEqual({ kind: "reports" });
    expect(parseTopic("reports:admin")).toEqual({ kind: "reportsAdmin" });
    expect(parseTopic("reports:moderators")).toEqual({ kind: "reportsModerators" });
    expect(parseTopic("listing:iphone-12-k3x9ab")).toEqual({ kind: "listing", slug: "iphone-12-k3x9ab" });
    expect(parseTopic("report:jalan-rusak-a1b2c3")).toEqual({ kind: "report", slug: "jalan-rusak-a1b2c3" });
  });

  it.each([
    ["kanal pribadi tidak boleh diminta", "user:1"],
    ["kosong", ""],
    ["tanpa slug", "listing:"],
    ["slug huruf besar", "listing:ABC"],
    ["slug berisi garis miring", "listing:a/b"],
    ["slug berawal tanda hubung", "report:-abc"],
    ["slug terlalu panjang", `listing:${"a".repeat(121)}`],
    ["awalan tidak dikenal", "forum:1"],
    ["topik admin dengan akhiran", "reports:admin:x"],
    ["wildcard", "*"],
  ])("menolak: %s", (_label, raw) => {
    expect(parseTopic(raw)).toBeNull();
  });
});

describe("authorizeTopics", () => {
  const lookups = (overrides: Partial<TopicLookups> = {}): TopicLookups => ({
    listing: async (slug) => ({ "aktif-aaa111": { sellerId: 7, isActive: true }, "mati-bbb222": { sellerId: 7, isActive: false } }[slug] ?? null),
    report: async (slug) =>
      ({
        "publik-aaa111": { authorId: 7, visibility: "PUBLIC" as const },
        "privat-bbb222": { authorId: 7, visibility: "PRIVATE" as const },
      }[slug] ?? null),
    ...overrides,
  });
  const buyer = { id: 5, role: "USER" as const };
  const seller = { id: 7, role: "USER" as const };
  const admin = { id: 1, role: "ADMIN" as const };

  it("selalu menyertakan kanal pribadi pengguna, tanpa diminta", async () => {
    expect(await authorizeTopics(buyer, [], lookups())).toEqual([topics.user(5)]);
  });

  it("tidak pernah memberi kanal pribadi orang lain, walau diminta", async () => {
    expect(await authorizeTopics(buyer, ["user:7"], lookups())).toEqual([topics.user(5)]);
  });

  it("topik admin hanya untuk admin", async () => {
    expect(await authorizeTopics(buyer, ["reports:admin"], lookups())).not.toContain("reports:admin");
    expect(await authorizeTopics({ id: 2, role: "MODERATOR" }, ["reports:admin"], lookups())).not.toContain("reports:admin");
    expect(await authorizeTopics(admin, ["reports:admin"], lookups())).toContain("reports:admin");
  });

  it("topik laporan moderator hanya untuk moderator", async () => {
    expect(await authorizeTopics({ id: 1, role: "ADMIN" }, ["reports:moderators"], lookups())).not.toContain("reports:moderators");
    expect(await authorizeTopics(buyer, ["reports:moderators"], lookups())).not.toContain("reports:moderators");
    expect(await authorizeTopics({ id: 2, role: "MODERATOR" }, ["reports:moderators"], lookups())).toContain("reports:moderators");
  });

  it("Marketplace dan daftar laporan terbuka untuk semua peran", async () => {
    for (const v of [buyer, admin, { id: 2, role: "MODERATOR" as const }]) {
      expect(await authorizeTopics(v, ["marketplace"], lookups())).toContain("marketplace");
      expect(await authorizeTopics(v, ["reports"], lookups())).toContain("reports");
    }
  });

  it("tawaran nonaktif hanya untuk penjualnya dan admin; yang tidak ada ditolak tanpa pesan", async () => {
    expect(await authorizeTopics(buyer, ["listing:aktif-aaa111"], lookups())).toContain("listing:aktif-aaa111");
    expect(await authorizeTopics(buyer, ["listing:mati-bbb222"], lookups())).not.toContain("listing:mati-bbb222");
    expect(await authorizeTopics(seller, ["listing:mati-bbb222"], lookups())).toContain("listing:mati-bbb222");
    expect(await authorizeTopics(buyer, ["listing:tidak-ada-ccc333"], lookups())).toEqual([topics.user(5)]);
    expect(await authorizeTopics(admin, ["listing:aktif-aaa111"], lookups())).toContain("listing:aktif-aaa111");
    expect(await authorizeTopics(admin, ["listing:mati-bbb222"], lookups())).toContain("listing:mati-bbb222");
  });

  it("laporan Private hanya untuk pelapor dan admin", async () => {
    expect(await authorizeTopics(buyer, ["report:privat-bbb222"], lookups())).not.toContain("report:privat-bbb222");
    expect(await authorizeTopics(seller, ["report:privat-bbb222"], lookups())).toContain("report:privat-bbb222");
    expect(await authorizeTopics(admin, ["report:privat-bbb222"], lookups())).toContain("report:privat-bbb222");
    expect(await authorizeTopics(buyer, ["report:publik-aaa111"], lookups())).toContain("report:publik-aaa111");
  });

  it("topik duplikat tidak dicari dua kali dan jumlah topik dibatasi", async () => {
    let calls = 0;
    const counting = lookups({ listing: async () => { calls++; return { sellerId: 7, isActive: true }; } });
    await authorizeTopics(buyer, ["listing:aaa", "listing:aaa", "listing:aaa"], counting);
    expect(calls).toBe(1);

    const many = Array.from({ length: 50 }, (_, i) => `listing:s${i}`);
    calls = 0;
    await authorizeTopics(buyer, many, counting);
    expect(calls).toBe(MAX_TOPICS);
  });
});
