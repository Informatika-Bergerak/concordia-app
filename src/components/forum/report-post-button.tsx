"use client";

import { useState, useTransition } from "react";
import { createForumPostReportAction } from "@/modules/report/actions";
import styles from "./post-card.module.css";

const reasons = [
  "Konten tidak pantas",
  "Spam atau promosi berlebihan",
  "Penipuan",
  "Pelecehan atau perundungan",
  "Informasi menyesatkan",
  "Pelanggaran lainnya",
] as const;

export function ReportPostButton({ postId }: { postId: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function close() {
    if (pending) return;
    setOpen(false);
    setError(null);
  }

  function submit() {
    if (!reason) {
      setError("Pilih alasan laporan.");
      return;
    }
    startTransition(async () => {
      const result = await createForumPostReportAction({ postId, reason, details: details.trim() || undefined });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      setReason("");
      setDetails("");
      setError(null);
      window.alert("Laporan berhasil dikirim.");
    });
  }

  return (
    <>
      <button type="button" className={styles.reportButton} onClick={() => setOpen(true)}>
        Laporkan postingan
      </button>
      {open && (
        <div className={styles.reportOverlay} role="presentation" onMouseDown={(event) => event.target === event.currentTarget && close()}>
          <div className={styles.reportModal} role="dialog" aria-modal="true" aria-labelledby={`report-title-${postId}`} onMouseDown={(event) => event.stopPropagation()}>
            <h2 id={`report-title-${postId}`}>Laporkan Postingan</h2>
            <p className={styles.reportHint}>Pilih alasan yang paling sesuai dengan pelanggaran postingan ini.</p>
            <div className={styles.reportReasons}>
              {reasons.map((item) => (
                <label key={item}>
                  <input type="radio" name={`post-report-reason-${postId}`} checked={reason === item} onChange={() => { setReason(item); setError(null); }} />
                  <span>{item}</span>
                </label>
              ))}
            </div>
            <textarea className={styles.reportDetails} value={details} onChange={(event) => { setDetails(event.target.value); setError(null); }} placeholder="Keterangan tambahan (opsional)" maxLength={1000} />
            {error && <p className={styles.reportError} role="alert">{error}</p>}
            <div className={styles.reportActions}>
              <button type="button" className={styles.reportCancel} onClick={close} disabled={pending}>Batal</button>
              <button type="button" className={styles.reportSubmit} onClick={submit} disabled={pending}>{pending ? "Mengirim..." : "Kirim Laporan"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
