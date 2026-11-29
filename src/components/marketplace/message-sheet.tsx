"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { startConversationAction } from "@/modules/marketplace/chat-actions";
import { MAX_MESSAGE_LENGTH } from "@/modules/marketplace/constants";
import { formatRupiah } from "@/modules/marketplace/format";
import { ListingPhoto } from "./listing-photo";
import styles from "./marketplace.module.css";

export type MessageTarget = {
  listingId: number;
  title: string;
  price: number;
  photoUrl: string | null;
  sellerName: string;
};

const QUICK_REPLIES = ["Saya tertarik dengan produk ini.", "Apa masih ada?", "Bagaimana kondisi produk ini?", "Apa bisa dikirim?"];

/** Dialog "Kirim pesan ke penjual" dengan balasan cepat; pesan pertama membuat percakapan lalu membukanya. */
export function MessageSheet({ target, onClose }: { target: MessageTarget; onClose: () => void }) {
  const router = useRouter();
  const titleId = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  function send() {
    const message = text.trim();
    if (message === "") {
      setError("Tulis pesan terlebih dahulu.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await startConversationAction({ listingId: target.listingId, text: message });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(`/marketplace/pesan/${result.conversationId}`);
    });
  }

  return (
    <div className={`${styles.overlay} ${styles.overlayCenter}`} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className={styles.sheetHeader}>
          <h2 id={titleId}>Kirim pesan ke {target.sellerName}</h2>
          <button type="button" className={`${styles.backBtn} ${styles.sheetClose}`} onClick={onClose} aria-label="Tutup">
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.sheetBody}>
          <div className={styles.offerSummary}>
            <ListingPhoto src={target.photoUrl} alt={`Foto ${target.title}`} className={styles.offerThumb} />
            <div>
              <p className={styles.offerTitle}>{target.title}</p>
              <p className={styles.offerMeta}>{formatRupiah(target.price)}</p>
            </div>
          </div>

          <div className={styles.quickReplies} role="group" aria-label="Balasan cepat">
            {QUICK_REPLIES.map((reply) => (
              <button key={reply} type="button" className={styles.chip} onClick={() => { setText(reply); setError(null); }}>
                {reply}
              </button>
            ))}
          </div>

          <label className={styles.field}>
            <span className={styles.visuallyHidden}>Pesan untuk penjual</span>
            <textarea
              className={styles.textarea}
              rows={4}
              maxLength={MAX_MESSAGE_LENGTH}
              placeholder="Tulis pesan Anda kepada penjual"
              value={text}
              onChange={(event) => { setText(event.target.value); setError(null); }}
              autoFocus
            />
          </label>
          <p className={styles.note}>Jangan bagikan alamat email, nomor telepon, atau informasi keuangan Anda.</p>
          {error && <p className={styles.error} role="alert">{error}</p>}

          <div className={styles.sheetActions}>
            <button type="button" className={styles.linkBtn} onClick={onClose}>Batal</button>
            <button type="button" className={styles.smallPrimaryBtn} onClick={send} disabled={pending || text.trim() === ""}>
              {pending ? "Mengirim…" : "Kirim Pesan"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
