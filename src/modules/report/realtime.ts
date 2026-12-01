import { publish } from "@/lib/realtime/hub";
import { topics } from "@/lib/realtime/topics";
import type { ReportVisibility } from "./types";

// Penerbit kejadian realtime laporan ("Report a Problem"). Dipanggil server action SETELAH data tersimpan.
// Muatan hanya berisi slug (tidak pernah judul, isi, atau identitas pelapor).
//
// Privasi: laporan Private tidak pernah diumumkan ke topik daftar publik `reports`; hanya admin
// (antrean), pelapor, dan yang membuka halaman laporan itu (yang sudah lolos hak lihat) yang tahu.

type ReportRef = { slug: string; authorId: number; visibility: ReportVisibility };

export type ReportEventKind = "created" | "updated" | "status" | "support";

export function emitReportEvent(report: ReportRef, kind: ReportEventKind): void {
  const targets = [topics.reportsAdmin, topics.report(report.slug), topics.user(report.authorId)];
  if (report.visibility !== "PRIVATE") targets.push(topics.reports);
  publish(targets, `report.${kind}`, { slug: report.slug });
}

/** Laporan konten forum selalu Private: hanya antrean admin dan pelapornya yang diberi tahu. */
export function emitForumReportEvent(report: { slug: string; authorId: number }): void {
  publish([topics.reportsAdmin, topics.user(report.authorId)], "report.created", { slug: report.slug });
}
