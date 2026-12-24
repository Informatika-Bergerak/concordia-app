import Link from "next/link";
import {
  ArrowUpRight,
  BookOpenText,
  CircleAlert,
  Compass,
  Handshake,
  LockKeyhole,
  MessageCircleMore,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import styles from "./ketentuan.module.css";

const sections = [
  { id: "akun", label: "Akun dan akses", Icon: ShieldCheck },
  { id: "perilaku", label: "Perilaku pengguna", Icon: UsersRound },
  { id: "konten", label: "Konten dan hak pengguna", Icon: BookOpenText },
  { id: "komunitas", label: "Forum, grup, dan event", Icon: MessageCircleMore },
  { id: "marketplace", label: "Jual beli dan pertemuan", Icon: Handshake },
  { id: "privasi", label: "Privasi dan keamanan", Icon: LockKeyhole },
  { id: "moderasi", label: "Laporan dan moderasi", Icon: CircleAlert },
  { id: "layanan", label: "Perubahan layanan", Icon: Compass },
];

export const metadata = {
  title: "Terms And Policies | ConCordia",
  description: "Ketentuan penggunaan dan panduan komunitas ConCordia.",
};

export default function KetentuanPage() {
  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.heroIcon} aria-hidden="true">
          <ShieldCheck size={24} />
        </div>
        <p className={styles.eyebrow}>PANDUAN CONCORDIA</p>
        <h1>Terms And Policies</h1>
        <p className={styles.heroText}>
          Aturan sederhana agar ruang komunitas, percakapan, dan transaksi di ConCordia tetap
          nyaman dan aman untuk semua.
        </p>
        <p className={styles.updated}>Diperbarui 24 Desember 2026</p>
      </header>

      <div className={styles.layout}>
        <nav className={styles.contents} aria-label="Daftar isi kebijakan">
          <h2>Di halaman ini</h2>
          {sections.map(({ id, label, Icon }) => (
            <a href={`#${id}`} key={id}>
              <Icon size={16} aria-hidden="true" />
              <span>{label}</span>
            </a>
          ))}
        </nav>

        <article className={styles.document}>
          <section className={styles.intro}>
            <h2>Selamat datang di ConCordia</h2>
            <p>
              ConCordia membantu pengguna terhubung melalui forum, grup, event, pesan, dan
              marketplace komunitas. Dengan membuat akun atau menggunakan fitur ConCordia, kamu
              setuju mengikuti ketentuan dan panduan di halaman ini. Fitur tertentu juga dapat
              memiliki aturan tambahan yang ditampilkan saat fitur digunakan.
            </p>
          </section>

          <section className={styles.policySection} id="akun">
            <span className={styles.sectionNumber}>01</span>
            <div>
              <h2>Akun dan akses</h2>
              <ul>
                <li>Gunakan informasi yang benar dan selalu perbarui informasi akun yang berubah.</li>
                <li>Jaga kerahasiaan kata sandi dan akses akunmu. Aktivitas melalui akunmu menjadi tanggung jawabmu.</li>
                <li>Jangan memakai akun orang lain, menyamar sebagai orang lain, atau mencoba mengakses area yang bukan hakmu.</li>
              </ul>
            </div>
          </section>

          <section className={styles.policySection} id="perilaku">
            <span className={styles.sectionNumber}>02</span>
            <div>
              <h2>Perilaku pengguna</h2>
              <p>Gunakan ConCordia dengan saling menghormati. Kamu tidak boleh:</p>
              <ul>
                <li>Mengirim ancaman, pelecehan, ujaran kebencian, intimidasi, atau konten yang menyerang seseorang.</li>
                <li>Menyebarkan spam, penipuan, informasi yang sengaja menyesatkan, atau tautan berbahaya.</li>
                <li>Mengganggu layanan, menghindari pembatasan, atau memakai fitur untuk melanggar hukum maupun hak orang lain.</li>
              </ul>
            </div>
          </section>

          <section className={styles.policySection} id="konten">
            <span className={styles.sectionNumber}>03</span>
            <div>
              <h2>Konten dan hak pengguna</h2>
              <p>
                Kamu tetap bertanggung jawab atas teks, foto, video, GIF, dan materi lain yang
                kamu unggah atau kirim. Pastikan kamu memiliki hak atau izin untuk membagikannya,
                dan jangan mengunggah materi yang melanggar privasi atau hak pihak lain.
              </p>
              <p>
                Kamu memberi ConCordia izin terbatas untuk menyimpan, menampilkan, dan mengirimkan
                konten tersebut sejauh diperlukan agar fitur yang kamu gunakan dapat berjalan.
                Hindari membagikan kata sandi, data keuangan, atau informasi sensitif melalui
                postingan dan percakapan.
              </p>
            </div>
          </section>

          <section className={styles.policySection} id="komunitas">
            <span className={styles.sectionNumber}>04</span>
            <div>
              <h2>Forum, grup, dan event</h2>
              <ul>
                <li>Pastikan postingan, komentar, dan informasi event relevan serta tidak menyesatkan.</li>
                <li>Hormati aturan grup. Konten di grup privat hanya untuk anggota yang memiliki akses.</li>
                <li>Jangan membagikan ulang percakapan atau informasi anggota tanpa izin mereka.</li>
              </ul>
            </div>
          </section>

          <section className={styles.policySection} id="marketplace">
            <span className={styles.sectionNumber}>05</span>
            <div>
              <h2>Jual beli dan pertemuan</h2>
              <p>
                Penjual bertanggung jawab atas keakuratan deskripsi, kondisi, harga, dan foto
                barang. Pembeli dan penjual perlu menyepakati detail transaksi secara langsung
                melalui percakapan dan memeriksa informasi sebelum mengambil keputusan.
              </p>
              <p>
                Jika bertemu untuk transaksi, pilih tempat umum dan beri tahu orang tepercaya.
                Jangan kirim uang atau data pribadi sebelum memahami risikonya. ConCordia tidak
                dapat memastikan identitas, kondisi barang, atau terpenuhinya kesepakatan antar pengguna.
              </p>
            </div>
          </section>

          <section className={styles.policySection} id="privasi">
            <span className={styles.sectionNumber}>06</span>
            <div>
              <h2>Privasi dan keamanan</h2>
              <p>
                Periksa pengaturan privasi profil sebelum membagikan informasi. Beberapa informasi
                yang kamu tampilkan di forum, grup, event, atau marketplace dapat dilihat pengguna
                lain sesuai visibilitas fitur tersebut. Laporkan aktivitas yang terasa tidak aman.
              </p>
              <Link className={styles.inlineLink} href="/privasi">
                Buka Privacy Centre <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </section>

          <section className={styles.policySection} id="moderasi">
            <span className={styles.sectionNumber}>07</span>
            <div>
              <h2>Laporan dan moderasi</h2>
              <p>
                Gunakan fitur laporan untuk menyampaikan dugaan pelanggaran. Tim moderator dapat
                meninjau laporan dan mengambil tindakan pada konten atau akun sesuai tingkat
                pelanggaran, termasuk membatasi akses ke fitur. Jangan gunakan laporan untuk
                mengganggu atau membalas pengguna lain.
              </p>
            </div>
          </section>

          <section className={styles.policySection} id="layanan">
            <span className={styles.sectionNumber}>08</span>
            <div>
              <h2>Perubahan layanan</h2>
              <p>
                Fitur dapat diperbarui, dihentikan sementara, atau disesuaikan untuk menjaga
                layanan tetap berjalan. Ketentuan juga dapat berubah; perubahan penting akan
                ditampilkan melalui ConCordia. Penggunaan setelah perubahan berlaku berarti kamu
                menggunakan layanan berdasarkan ketentuan terbaru.
              </p>
            </div>
          </section>

          <footer className={styles.helpCard}>
            <div>
              <h2>Masih ada yang ingin ditanyakan?</h2>
              <p>Hubungi tim ConCordia melalui halaman bantuan.</p>
            </div>
            <Link href="/bantuan/dukungan">
              Buka bantuan <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </footer>
        </article>
      </div>
    </main>
  );
}
