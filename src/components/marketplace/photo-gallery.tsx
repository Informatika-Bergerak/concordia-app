"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Expand, Image as ImageIcon, X } from "lucide-react";
import styles from "./marketplace.module.css";

type Props = {
  photos: string[];
  title: string;
};

/**
 * Panggung foto di halaman detail (gaya penampil foto Facebook): latar buram dari foto yang sama,
 * foto utuh tanpa terpotong, panah, penghitung, dan deretan thumbnail. Klik foto membuka layar penuh.
 */
export function PhotoGallery({ photos, title }: Props) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const count = photos.length;
  const current = Math.min(index, Math.max(count - 1, 0));

  const go = useCallback((step: number) => setIndex((i) => (i + step + count) % count), [count]);

  if (count === 0) {
    return (
      <div className={styles.gStage} role="img" aria-label={`Tidak ada foto untuk ${title}`}>
        <span className={styles.photoFallback}><ImageIcon size={48} aria-hidden="true" /></span>
      </div>
    );
  }

  return (
    <div className={styles.gallery}>
      <div className={styles.gStage}>
        <Image src={photos[current]} alt="" aria-hidden="true" fill unoptimized className={styles.gBackdrop} />
        <button type="button" className={styles.gMain} onClick={() => setOpen(true)} aria-label={`Lihat foto ${current + 1} dari ${count} layar penuh`}>
          <Image src={photos[current]} alt={`Foto ${current + 1} dari ${count}: ${title}`} fill unoptimized priority className={styles.gImg} />
        </button>
        <span className={styles.gExpand} aria-hidden="true"><Expand size={16} /></span>
        {count > 1 && (
          <>
            <button type="button" className={`${styles.gArrow} ${styles.gPrev}`} onClick={() => go(-1)} aria-label="Foto sebelumnya">
              <ChevronLeft size={24} aria-hidden="true" />
            </button>
            <button type="button" className={`${styles.gArrow} ${styles.gNext}`} onClick={() => go(1)} aria-label="Foto berikutnya">
              <ChevronRight size={24} aria-hidden="true" />
            </button>
            <span className={styles.gCount} aria-hidden="true">{current + 1} / {count}</span>
          </>
        )}
      </div>

      {count > 1 && (
        <ul className={styles.gThumbs} aria-label="Pilih foto">
          {photos.map((src, i) => (
            <li key={src}>
              <button type="button" className={`${styles.gThumb} ${i === current ? styles.gThumbActive : ""}`} onClick={() => setIndex(i)} aria-label={`Foto ${i + 1}`} aria-current={i === current}>
                <Image src={src} alt="" fill unoptimized className={styles.photoImg} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && <Lightbox photos={photos} start={current} title={title} onClose={() => setOpen(false)} onChange={setIndex} />}
    </div>
  );
}

function Lightbox({ photos, start, title, onClose, onChange }: { photos: string[]; start: number; title: string; onClose: () => void; onChange: (index: number) => void }) {
  const [index, setIndex] = useState(start);
  const closeRef = useRef<HTMLButtonElement>(null);
  const touchX = useRef<number | null>(null);
  const count = photos.length;

  const go = useCallback(
    (step: number) => {
      setIndex((i) => {
        const next = (i + step + count) % count;
        onChange(next);
        return next;
      });
    },
    [count, onChange],
  );

  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowLeft" && count > 1) go(-1);
      else if (event.key === "ArrowRight" && count > 1) go(1);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      trigger?.focus?.();
    };
  }, [count, go, onClose]);

  return (
    <div
      className={styles.lightbox}
      role="dialog"
      aria-modal="true"
      aria-label={`Foto ${title}`}
      onTouchStart={(event) => { touchX.current = event.touches[0].clientX; }}
      onTouchEnd={(event) => {
        if (touchX.current === null || count < 2) return;
        const dx = event.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
      }}
    >
      <button ref={closeRef} type="button" className={styles.lbClose} onClick={onClose} aria-label="Tutup">
        <X size={24} aria-hidden="true" />
      </button>

      <div className={styles.lbStage} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
        <Image src={photos[index]} alt={`Foto ${index + 1} dari ${count}: ${title}`} fill unoptimized className={styles.lbImg} />
      </div>

      {count > 1 && (
        <>
          <button type="button" className={`${styles.gArrow} ${styles.gPrev}`} onClick={() => go(-1)} aria-label="Foto sebelumnya">
            <ChevronLeft size={28} aria-hidden="true" />
          </button>
          <button type="button" className={`${styles.gArrow} ${styles.gNext}`} onClick={() => go(1)} aria-label="Foto berikutnya">
            <ChevronRight size={28} aria-hidden="true" />
          </button>
          <div className={styles.lbBar}>
            <span>{index + 1} / {count}</span>
            <ul className={styles.gThumbs}>
              {photos.map((src, i) => (
                <li key={src}>
                  <button type="button" className={`${styles.gThumb} ${i === index ? styles.gThumbActive : ""}`} onClick={() => { setIndex(i); onChange(i); }} aria-label={`Foto ${i + 1}`} aria-current={i === index}>
                    <Image src={src} alt="" fill unoptimized className={styles.photoImg} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
