import Link from "next/link";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  MessageCircle,
  ShoppingBag,
  UsersRound,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import styles from "./tentang.module.css";

const features = [
  {
    title: "Forum komunitas",
    description: "Bagikan informasi, ide, dan percakapan bersama komunitas kampus.",
    href: "/beranda",
    Icon: MessageCircle,
  },
  {
    title: "Grup",
    description: "Temukan ruang untuk komunitas dengan minat dan kegiatan yang sama.",
    href: "/grup",
    Icon: UsersRound,
  },
  {
    title: "Event",
    description: "Jelajahi agenda dan kegiatan yang dibagikan di ConCordia.",
    href: "/event",
    Icon: CalendarDays,
  },
  {
    title: "Chat",
    description: "Terhubung lewat percakapan pribadi, grup, dan marketplace.",
    href: "/chat",
    Icon: MessageCircle,
  },
  {
    title: "Marketplace",
    description: "Temukan barang yang ditawarkan oleh komunitas kampus.",
    href: "/marketplace",
    Icon: ShoppingBag,
  },
  {
    title: "Notifikasi",
    description: "Ikuti kabar dan interaksi terbaru yang berkaitan dengan akunmu.",
    href: "/notifikasi",
    Icon: Bell,
  },
];

export const metadata = {
  title: "About | ConCordia",
  description: "Kenali ConCordia, platform komunitas kampus terpadu.",
};

export default function TentangPage() {
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <span className={styles.logo}>
          <Logo variant="full" size={58} />
        </span>
        <p className={styles.eyebrow}>TENTANG KAMI</p>
        <h1>Komunitas kampus, lebih terhubung.</h1>
        <p className={styles.heroText}>
          ConCordia adalah platform komunitas kampus terpadu untuk mahasiswa, dosen, dan staf.
          Satu tempat untuk berbagi kabar, menemukan komunitas, dan mengikuti kegiatan kampus.
        </p>
        <Link href="/beranda" className={styles.primaryLink}>
          Jelajahi ConCordia <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <span className={styles.heroMark} aria-hidden="true"><UsersRound size={120} strokeWidth={1} /></span>
      </header>

      <section className={styles.features} aria-labelledby="features-title">
        <div className={styles.sectionHeading}>
          <p className={styles.eyebrow}>YANG BISA KAMU TEMUKAN</p>
          <h2>Aktivitas komunitas dalam satu platform</h2>
          <p>Gunakan fitur sesuai kebutuhanmu, mulai dari berbagi informasi sampai menjalin percakapan.</p>
        </div>

        <div className={styles.featureGrid}>
          {features.map(({ title, description, href, Icon }) => (
            <Link className={styles.featureCard} href={href} key={href}>
              <span className={styles.featureIcon} aria-hidden="true"><Icon size={19} /></span>
              <strong>{title}</strong>
              <span className={styles.featureDescription}>{description}</span>
              <span className={styles.featureAction}>
                Buka fitur <ArrowRight size={14} aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className={styles.community} aria-labelledby="community-title">
        <div className={styles.communityIcon} aria-hidden="true"><UsersRound size={21} /></div>
        <div>
          <p className={styles.eyebrow}>RUANG BERSAMA</p>
          <h2>Dibangun untuk saling terhubung</h2>
          <p>
            Jaga percakapan tetap saling menghargai, bagikan informasi dengan bertanggung jawab,
            dan hormati privasi anggota lain agar ruang komunitas terasa nyaman bagi semua.
          </p>
        </div>
      </section>

      <footer className={styles.footer}>
        <div>
          <h2>Perlu bantuan?</h2>
          <p>Temukan jawaban dan baca panduan penggunaan ConCordia.</p>
        </div>
        <div className={styles.footerLinks}>
          <Link href="/bantuan/dukungan">Support</Link>
          <Link href="/bantuan/ketentuan">Terms And Policies</Link>
        </div>
      </footer>
    </div>
  );
}
