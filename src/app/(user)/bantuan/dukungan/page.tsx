import Link from "next/link";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  CircleHelp,
  Compass,
  LockKeyhole,
  MapPin,
  MessageCircle,
  ShoppingBag,
  UsersRound,
} from "lucide-react";
import styles from "./dukungan.module.css";

const helpTopics = [
  {
    title: "Panduan akun dan privasi",
    description: "Pelajari visibilitas profil dan informasi yang kamu bagikan.",
    href: "/bantuan/ketentuan#privasi",
    label: "Baca panduan privasi",
    Icon: LockKeyhole,
  },
  {
    title: "Pesan dan percakapan",
    description: "Temukan chat pribadi, chat grup, dan percakapan marketplace.",
    href: "/chat",
    label: "Buka Chat",
    Icon: MessageCircle,
  },
  {
    title: "Marketplace",
    description: "Jelajahi barang, hubungi penjual, atau kelola listing milikmu.",
    href: "/marketplace",
    label: "Buka Marketplace",
    Icon: ShoppingBag,
  },
  {
    title: "Grup komunitas",
    description: "Cari grup publik, lihat grup yang diikuti, dan cek akses grup privat.",
    href: "/grup",
    label: "Buka Grup",
    Icon: UsersRound,
  },
  {
    title: "Event",
    description: "Lihat event komunitas dan informasi lokasi yang dibagikan.",
    href: "/event",
    label: "Buka Event",
    Icon: CalendarDays,
  },
  {
    title: "Notifikasi",
    description: "Periksa pembaruan aktivitas dan interaksi di komunitas.",
    href: "/notifikasi",
    label: "Buka Notifikasi",
    Icon: Bell,
  },
];

const questions = [
  {
    question: "Bagaimana cara mengubah kata sandi?",
    answer: (
      <>
        Buka halaman <Link href="/change-password">Ubah Kata Sandi</Link> saat sudah masuk ke
        akunmu, lalu ikuti instruksi di halaman tersebut.
      </>
    ),
  },
  {
    question: "Kenapa lokasi perangkat tidak terdeteksi?",
    answer: (
      <>
        Izinkan akses lokasi untuk browser dan perangkat, aktifkan Layanan Lokasi, lalu coba
        kembali. Akses lokasi browser memerlukan koneksi aman (HTTPS) atau localhost. Kamu juga
        bisa memilih titik di peta atau memasukkan koordinat secara manual.
      </>
    ),
  },
  {
    question: "Bagaimana cara menemukan percakapan marketplace?",
    answer: (
      <>
        Buka <Link href="/chat">Chat</Link> untuk melihat percakapan yang tersedia. Percakapan
        terkait barang juga dapat dibuka dari halaman barang di Marketplace.
      </>
    ),
  },
  {
    question: "Apa yang harus dilakukan jika menemukan konten bermasalah?",
    answer: (
      <>
        Buka halaman <Link href="/laporan">Laporan</Link> untuk melihat alur pelaporan yang
        tersedia. Cantumkan keterangan yang jelas agar laporan dapat ditinjau.
      </>
    ),
  },
  {
    question: "Di mana saya bisa membaca aturan penggunaan?",
    answer: (
      <>
        Baca <Link href="/bantuan/ketentuan">Terms And Policies</Link> untuk panduan akun,
        komunitas, konten, marketplace, privasi, dan moderasi.
      </>
    ),
  },
];

export const metadata = {
  title: "Support | ConCordia",
  description: "Pusat bantuan dan jawaban untuk fitur ConCordia.",
};

export default function DukunganPage() {
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <span className={styles.heroIcon} aria-hidden="true">
          <CircleHelp size={25} />
        </span>
        <div>
          <p className={styles.eyebrow}>CONCORDIA SUPPORT</p>
          <h1>Pusat Bantuan</h1>
          <p className={styles.heroText}>
            Temukan panduan singkat untuk akun, komunitas, percakapan, dan fitur ConCordia.
          </p>
        </div>
        <span className={styles.heroDecoration} aria-hidden="true">
          <Compass size={94} strokeWidth={1} />
        </span>
      </header>

      <section className={styles.topics} aria-labelledby="topics-title">
        <div className={styles.sectionHeader}>
          <div>
            <p className={styles.eyebrow}>PANDUAN FITUR</p>
            <h2 id="topics-title">Apa yang ingin kamu lakukan?</h2>
          </div>
          <MapPin className={styles.headerIcon} size={20} aria-hidden="true" />
        </div>

        <div className={styles.topicGrid}>
          {helpTopics.map(({ title, description, href, label, Icon }) => (
            <Link href={href} className={styles.topicCard} key={href}>
              <span className={styles.topicIcon} aria-hidden="true">
                <Icon size={19} />
              </span>
              <span className={styles.topicCopy}>
                <strong>{title}</strong>
                <span>{description}</span>
                <span className={styles.topicLink}>
                  {label} <ArrowRight size={14} aria-hidden="true" />
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className={styles.faq} aria-labelledby="faq-title">
        <div className={styles.sectionHeader}>
          <div>
            <p className={styles.eyebrow}>JAWABAN CEPAT</p>
            <h2 id="faq-title">Pertanyaan yang sering ditanyakan</h2>
          </div>
          <CircleHelp className={styles.headerIcon} size={20} aria-hidden="true" />
        </div>

        <div className={styles.questions}>
          {questions.map(({ question, answer }) => (
            <details className={styles.question} key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className={styles.footer}>
        <div>
          <h2>Gunakan ConCordia dengan nyaman</h2>
          <p>Lihat panduan komunitas dan ketentuan penggunaan sebelum berbagi konten.</p>
        </div>
        <Link href="/bantuan/ketentuan">
          Baca Terms And Policies <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </footer>
    </div>
  );
}
