"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { toggleProfilePrivacyAction } from "@/app/(user)/profil/actions";
import styles from "./privasi.module.css";

export function ProfileVisibilityControl({ initialPrivate }: { initialPrivate: boolean }) {
  const [isPrivate, setIsPrivate] = useState(initialPrivate);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function toggleVisibility() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await toggleProfilePrivacyAction();
      if (result.ok) {
        setIsPrivate(result.isPrivate);
        setNotice(`Profil berhasil diubah menjadi ${result.isPrivate ? "privat" : "publik"}.`);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <section className={styles.visibilityCard} aria-labelledby="visibility-title">
      <div className={styles.visibilityHeading}>
        <span className={styles.visibilityIcon} aria-hidden="true">
          {isPrivate ? <EyeOff size={19} /> : <Eye size={19} />}
        </span>
        <div>
          <p className={styles.eyebrow}>VISIBILITAS PROFIL</p>
          <h2 id="visibility-title">Profil {isPrivate ? "privat" : "publik"}</h2>
        </div>
      </div>

      <p className={styles.visibilityDescription}>
        {isPrivate
          ? "Aktivitas dan konten profil tertentu dibatasi untuk pengguna lain. Ubah ke publik jika ingin profil lebih mudah ditemukan."
          : "Pengguna lain dapat menemukan profil dan melihat aktivitas yang tersedia untuk publik. Ubah ke privat untuk membatasi visibilitas profil."}
      </p>

      <button
        type="button"
        className={styles.toggleButton}
        onClick={toggleVisibility}
        disabled={pending}
        aria-pressed={isPrivate}
      >
        {pending ? (
          <>
            <LoaderCircle size={16} className={styles.spinner} aria-hidden="true" /> Menyimpan...
          </>
        ) : isPrivate ? (
          <>
            <Eye size={16} aria-hidden="true" /> Jadikan profil publik
          </>
        ) : (
          <>
            <EyeOff size={16} aria-hidden="true" /> Jadikan profil privat
          </>
        )}
      </button>

      {error && <p className={styles.error} role="alert">{error}</p>}
      {notice && <p className={styles.statusMessage} role="status">{notice}</p>}
    </section>
  );
}
