import { canViewListing, canViewMarketplace } from "@/modules/marketplace/rules";
import { canViewReport, type ViewerRole } from "@/modules/report/rules";
import { MAX_TOPICS, parseTopic, topics } from "./topics";

type Viewer = { id: number; role: ViewerRole };

/** Pencarian data yang dibutuhkan untuk menilai hak berlangganan; disuntikkan agar mudah diuji. */
export type TopicLookups = {
  listing(slug: string): Promise<{ sellerId: number; isActive: boolean } | null>;
  report(slug: string): Promise<{ authorId: number; visibility: "PUBLIC" | "ANONYMOUS" | "PRIVATE" } | null>;
};

/**
 * Menyaring topik yang diminta browser menjadi yang boleh diikuti pengguna ini. Aturannya sama dengan
 * aturan melihat halamannya: topik yang tidak boleh dibuang tanpa pesan (tidak dibedakan dari yang
 * tidak ada). Topik `user:<id>` milik pengguna ditambahkan di sini, tidak pernah diterima dari browser.
 */
export async function authorizeTopics(viewer: Viewer, requested: readonly string[], lookups: TopicLookups): Promise<string[]> {
  const allowed = new Set<string>([topics.user(viewer.id)]);

  for (const raw of [...new Set(requested)].slice(0, MAX_TOPICS)) {
    const topic = parseTopic(raw);
    if (!topic) continue;

    switch (topic.kind) {
      case "marketplace":
        if (canViewMarketplace(viewer.role)) allowed.add(raw);
        break;
      case "reports":
        allowed.add(raw);
        break;
      case "reportsAdmin":
        if (viewer.role === "ADMIN") allowed.add(raw);
        break;
      case "reportsModerators":
        if (viewer.role === "MODERATOR") allowed.add(raw);
        break;
      case "listing": {
        const listing = await lookups.listing(topic.slug);
        if (listing && canViewListing(viewer, listing)) allowed.add(raw);
        break;
      }
      case "report": {
        const report = await lookups.report(topic.slug);
        if (report && canViewReport(viewer, report)) allowed.add(raw);
        break;
      }
    }
  }
  return [...allowed];
}
