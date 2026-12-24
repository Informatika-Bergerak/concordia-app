import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Eye, EyeOff, FileText, ShieldCheck } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { getCurrentUser } from "@/lib/auth/guards";
import { ProfileVisibilityControl } from "./profile-visibility-control";
import styles from "./privasi.module.css";

export const metadata = {
  title: "Privacy Centre | ConCordia",
  description: "Kelola visibilitas profil dan pahami pilihan privasi ConCordia.",
};

export default async function PrivasiPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const displayName = user.nickname?.trim() || user.officialName;

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <span className={styles.heroIcon} aria-hidden="true">
          <ShieldCheck size={24} />
        </span>
        <div>
          <p className={styles.eyebrow}>PENGATURAN AKUN</p>
          <h1>Privacy Centre</h1>
          <p className={styles.heroText}>
            Tentukan visibilitas profilmu dan pahami bagaimana pilihan ini memengaruhi aktivitas komunitas.
          </p>
        </div>
      </header>

      <section className={styles.profileCard} aria-labelledby="privacy-profile-title">
        <Avatar name={displayName} src={user.fotoProfil} size={52} />
        <div className={styles.profileCopy}>
          <p>Pengaturan untuk profil</p>
          <h2 id="privacy-profile-title">{displayName}</h2>
          <span>@{user.username}</span>
        </div>
        <span className={`${styles.status} ${user.isProfilePrivate ? styles.statusPrivate : styles.statusPublic}`}>
          {user.isProfilePrivate ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
          {user.isProfilePrivate ? "Privat" : "Publik"}
        </span>
      </section>

      <ProfileVisibilityControl initialPrivate={user.isProfilePrivate} />

      <section className={styles.infoGrid} aria-label="Informasi privasi profil">
        <article className={styles.infoCard}>
          <span className={styles.infoIcon} aria-hidden="true"><Eye size={18} /></span>
          <div>
            <h2>Profil publik</h2>
            <p>Profil dan aktivitas komunitas yang mendukung visibilitas publik dapat ditemukan oleh pengguna lain.</p>
          </div>
        </article>
        <article className={styles.infoCard}>
          <span className={styles.infoIcon} aria-hidden="true"><EyeOff size={18} /></span>
          <div>
            <h2>Profil privat</h2>
            <p>Konten dan aktivitas profil tertentu dibatasi untuk pengguna lain. Kamu tetap dapat melihat profilmu sendiri.</p>
          </div>
        </article>
      </section>

      <aside className={styles.notice}>
        <ShieldCheck size={18} aria-hidden="true" />
        <p>
          Saat profil dibuat privat, XP dari aktivitas forum yang memenuhi syarat ditangguhkan sementara.
          Jika profil dibuka kembali, XP tersebut dipulihkan sesuai riwayat aktivitas.
        </p>
      </aside>

      <footer className={styles.footer}>
        <div>
          <span className={styles.footerIcon} aria-hidden="true"><FileText size={18} /></span>
          <div>
            <h2>Pelajari panduan privasi</h2>
            <p>Baca ketentuan tentang visibilitas, konten, dan keamanan akun.</p>
          </div>
        </div>
        <Link href="/bantuan/ketentuan#privasi">
          Buka panduan <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </footer>
    </div>
  );
}
