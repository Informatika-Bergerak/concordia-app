
import Link from "next/link";
import { ExternalLink, FileWarning, UserRound } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { DashboardBarChart } from "@/components/dashboard-bar-chart";
import { requireRole } from "../../lib/auth/guards";
import { getForumPostReports } from "@/modules/report/queries";
import { CATEGORY_LABELS, STATUS_LABELS, STATUS_OPTIONS } from "@/modules/report/constants";
import { getPendingModerationEvents } from "@/modules/event/queries";
import { EventModerationList } from "./event-moderation-list";

export default async function ModeratorPage() {
  const session = await requireRole(["MODERATOR", "ADMIN"]);
  const [reports, pendingEvents] = await Promise.all([
    getForumPostReports(),
    getPendingModerationEvents(),
  ]);
  const waiting = reports.filter((report) => report.status === "UNVERIFIED").length;
  const reportStatusChart = STATUS_OPTIONS.map(([status, label]) => ({
    label,
    value: reports.filter((report) => report.status === status).length,
  }));
  const eventCategoryCounts = pendingEvents.reduce<Record<string, number>>((counts, event) => {
    counts[event.category] = (counts[event.category] ?? 0) + 1;
    return counts;
  }, {});
  const eventCategoryChart = Object.entries(eventCategoryCounts)
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  return (
    <AppShell user={session.user}>
      <h1 className="page-title">Pusat moderasi</h1>
      <p className="page-sub">Antrean kerja untuk meninjau laporan forum dan pengajuan event lokasi sendiri yang membutuhkan tindakan.</p>

      <div className="grid">
        <div className="card stat"><div className="num">{reports.length}</div><div className="label">Konten ditandai</div><p style={{ marginTop: 8 }}>Total laporan postingan forum.</p></div>
        <div className="card stat"><div className="num">{waiting}</div><div className="label">Laporan masuk</div><p style={{ marginTop: 8 }}>Menunggu tinjauan admin.</p></div>
        <div className="card stat"><div className="num">{pendingEvents.length}</div><div className="label">Total pengajuan event</div><p style={{ marginTop: 8 }}>Menunggu konfirmasi publikasi.</p></div>
      </div>

      <div className="dashboard-chart-grid">
        <DashboardBarChart title="Status laporan forum" description="Distribusi laporan konten forum yang masuk." items={reportStatusChart} />
        <DashboardBarChart title="Kategori event" description="Pengajuan event berdasarkan kategori." items={eventCategoryChart} />
      </div>

      <h2 className="section-title">Pengajuan event</h2>
      <EventModerationList initialEvents={pendingEvents} />

      <h2 className="section-title">Laporan postingan forum</h2>
      {reports.length === 0 ? <div className="notice">Belum ada laporan postingan forum.</div> : (
        <div className="moderation-report-grid">
          {reports.map((report) => (
            <article className="moderation-report-card" key={report.id}>
              <header>
                <span className="moderation-report-icon"><FileWarning size={18} /></span>
                <div>
                  <span className="moderation-report-category">{CATEGORY_LABELS[report.category]}</span>
                  <span className={`moderation-report-status status-${report.status.toLowerCase()}`}>{STATUS_LABELS[report.status]}</span>
                </div>
              </header>
              <p className="moderation-report-summary">{report.description}</p>
              <dl>
                <div><dt><UserRound size={14} />Pelapor</dt><dd>{report.authorName} <small>@{report.authorUsername}</small></dd></div>
                <div><dt><UserRound size={14} />Pemilik postingan</dt><dd>{report.forumPostAuthorName ?? "Tidak tersedia"}</dd></div>
              </dl>
              <details>
                <summary>Lihat rincian laporan</summary>
                <p>{report.forumPostText ?? "Isi postingan tidak lagi tersedia."}</p>
              </details>
              <footer>
                {report.forumPostId ? (
                  <Link href={`/beranda/post/${report.forumPostId}`} className="moderation-report-link">
                    Buka postingan <ExternalLink size={15} />
                  </Link>
                ) : <span className="moderation-report-removed">Postingan sudah dihapus</span>}
              </footer>
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}