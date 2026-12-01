import { afterEach, describe, expect, it, vi } from "vitest";
import { hub, MAX_CONNECTIONS_PER_USER, publish, type RealtimeEvent } from "../src/lib/realtime/hub";

const unsubs: (() => void)[] = [];
const listen = (topicList: string[]) => {
  const events: RealtimeEvent[] = [];
  unsubs.push(hub.subscribe(topicList, (e) => events.push(e)));
  return events;
};

afterEach(() => {
  while (unsubs.length) unsubs.pop()!();
});

describe("hub realtime", () => {
  it("meneruskan kejadian hanya ke pelanggan topik yang disebut", () => {
    const a = listen(["user:1"]);
    const b = listen(["user:2"]);
    expect(hub.publish(["user:1"], "chat.message", { conversationId: 5 })).toBe(1);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ type: "chat.message", topics: ["user:1"], data: { conversationId: 5 } });
    expect(b).toHaveLength(0);
  });

  it("pelanggan beberapa topik tujuan hanya menerima satu salinan, memuat semua topik yang cocok", () => {
    const events = listen(["listing:abc", "user:7", "marketplace"]);
    hub.publish(["marketplace", "listing:abc", "user:7", "user:99"], "listing.updated", { slug: "abc" });
    expect(events).toHaveLength(1);
    expect(events[0].topics.sort()).toEqual(["listing:abc", "marketplace", "user:7"]);
  });

  it("pelanggan yang sama pada satu topik tidak menerima ganda walau topik disebut dua kali", () => {
    const events = listen(["user:1", "user:1"]);
    hub.publish(["user:1", "user:1"], "x");
    expect(events).toHaveLength(1);
  });

  it("berhenti berlangganan menghentikan kejadian dan membersihkan topik kosong", () => {
    const before = hub.stats();
    const unsubscribe = hub.subscribe(["user:42"], () => {});
    expect(hub.stats().topics).toBe(before.topics + 1);
    unsubscribe();
    expect(hub.stats()).toEqual(before);
    expect(hub.publish(["user:42"], "x")).toBe(0);
  });

  it("kegagalan satu penerima tidak menghalangi yang lain dan tidak dilempar ke pemanggil", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    unsubs.push(hub.subscribe(["user:1"], () => { throw new Error("rusak"); }));
    const ok = listen(["user:1"]);
    expect(() => publish(["user:1"], "x")).not.toThrow();
    expect(ok).toHaveLength(1);
    spy.mockRestore();
  });

  it("id kejadian naik dan sama untuk semua penerima satu siaran", () => {
    const a = listen(["user:1"]);
    const b = listen(["user:2"]);
    hub.publish(["user:1", "user:2"], "x");
    hub.publish(["user:1"], "y");
    expect(a[0].id).toBe(b[0].id);
    expect(a[1].id).toBeGreaterThan(a[0].id);
  });

  it("tanpa pelanggan, siaran tidak menghasilkan apa pun", () => {
    expect(hub.publish(["user:404"], "x")).toBe(0);
  });

  it("hub satu per proses (globalThis), sehingga modul yang dimuat ganda memakai hub yang sama", async () => {
    vi.resetModules();
    const again = await import("../src/lib/realtime/hub");
    expect(again.hub).toBe(hub);
  });

  it("batas sambungan per pengguna: tolak setelah penuh, pulih setelah dilepas, pelepasan idempoten", () => {
    const releases = Array.from({ length: MAX_CONNECTIONS_PER_USER }, () => hub.acquire(9001)!);
    expect(releases.every(Boolean)).toBe(true);
    expect(hub.acquire(9001)).toBeNull();
    expect(hub.acquire(9002)).not.toBeNull(); // pengguna lain tidak terpengaruh
    releases[0]();
    releases[0](); // dipanggil dua kali tidak mengurangi dua kali
    const again = hub.acquire(9001);
    expect(again).not.toBeNull();
    expect(hub.acquire(9001)).toBeNull();
    again!();
    releases.slice(1).forEach((r) => r());
    expect(hub.stats().connectedUsers).toBeLessThanOrEqual(1); // sisa hanya 9002
  });
});
