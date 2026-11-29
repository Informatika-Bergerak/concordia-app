
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { requireRole } from "../../lib/auth/guards";
import { getForumPostReports } from "@/modules/report/queries";
import { CATEGORY_LABELS, STATUS_LABELS } from "@/modules/report/constants";

export default async function ModeratorPage() {
  const session = await requireRole(["MODERATOR", "ADMIN"]);
  const reports = await getForumPostReports();
  const waiting = reports.filter((report) => report.status === "UNVERIFIED").length;

  return (
    <AppShell user={session.user}>
      <h1 className="page-title">Panel Moderasi</h1>
      <p className="page-sub">Tinjau laporan postingan forum yang membutuhkan perhatian.</p>

      <div className="grid">
        <div className="card stat"><div className="num">{reports.length}</div><div className="label">Konten ditandai</div><p style={{ marginTop: 8 }}>Total laporan postingan forum.</p></div>
        <div className="card stat"><div className="num">{waiting}</div><div className="label">Laporan masuk</div><p style={{ marginTop: 8 }}>Menunggu tinjauan admin.</p></div>
      </div>

      {reports.length === 0 ? <div className="notice">Belum ada laporan postingan forum.</div> : (
        <div className="grid" style={{ marginTop: 24 }}>
          {reports.map((report) => (
            <article className="card" key={report.id}>
              <strong>{CATEGORY_LABELS[report.category]}</strong>
              <p>{report.description}</p>
              <p><strong>Pelapor:</strong> {report.authorName} (@{report.authorUsername})</p>
              <p><strong>Pemilik postingan:</strong> {report.forumPostAuthorName ?? "Tidak tersedia"}</p>
              <p><strong>Status:</strong> {STATUS_LABELS[report.status]}</p>
              {report.forumPostId ? <Link href={`/beranda/post/${report.forumPostId}`}>Lihat postingan</Link> : <span>Postingan sudah dihapus</span>}
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}