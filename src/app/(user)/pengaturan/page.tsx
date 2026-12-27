import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Bell,
  CircleHelp,
  Eye,
  FileText,
  KeyRound,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { getCurrentUser } from "@/lib/auth/guards";
import styles from "./pengaturan.module.css";

const options = [
  {
    title: "Informasi profil",
    description: "Ubah nama tampilan, foto, kontak, jurusan, dan bio profil.",
    href: "/profil/ubah",
    action: "Edit profil",
    Icon: UserRound,
    group: "Akun dan keamanan",
  },
  {
    title: "Kata sandi",
    description: "Perbarui kata sandi akun untuk menjaga keamanan akses.",
    href: "/change-password",
    action: "Ganti kata sandi",
    Icon: KeyRound,
    group: "Akun dan keamanan",
  },
  {
    title: "Privasi profil",
    description: "Atur profil menjadi publik atau privat dari menu opsi di halaman profil.",
    href: "/profil",
    action: "Buka profil",
    Icon: Eye,
    group: "Preferensi dan bantuan",
  },
  {
    title: "Notifikasi",
    description: "Lihat kabar tentang pesan dan aktivitas komunitas terbaru.",
    href: "/notifikasi",
    action: "Lihat notifikasi",
    Icon: Bell,
    group: "Preferensi dan bantuan",
  },
  {
    title: "Terms And Policies",
    description: "Baca ketentuan penggunaan dan panduan komunitas ConCordia.",
    href: "/bantuan/ketentuan",
    action: "Baca ketentuan",
    Icon: FileText,
    group: "Preferensi dan bantuan",
  },
  {
    title: "Pusat bantuan",
    description: "Temukan jawaban untuk penggunaan fitur ConCordia.",
    href: "/bantuan/dukungan",
    action: "Buka bantuan",
    Icon: CircleHelp,
    group: "Preferensi dan bantuan",
  },
];

const settingsGroups = [
  { id: "account", title: "Akun dan keamanan" },
  { id: "preferences", title: "Preferensi dan bantuan" },
] as const;

export const metadata = {
  title: "Setting | ConCordia",
  description: "Kelola akun dan preferensi ConCordia.",
};

export default async function PengaturanPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const displayName = user.nickname?.trim() || user.officialName;
  const accountType = user.userType === "DOSEN" ? "Dosen" : user.userType === "MAHASISWA" ? "Mahasiswa" : "Anggota ConCordia";

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>AKUN CONCORDIA</p>
          <h1>Setting</h1>
          <p className={styles.intro}>Kelola informasi akun dan temukan pengaturan yang kamu perlukan.</p>
        </div>
      </header>

      <section className={styles.accountCard} aria-labelledby="account-title">
        <Avatar name={displayName} src={user.fotoProfil} size={58} />
        <div className={styles.accountCopy}>
          <p className={styles.accountLabel}>Akun yang sedang digunakan</p>
          <h2 id="account-title">{displayName}</h2>
          <p className={styles.accountMeta}>
            @{user.username} <span aria-hidden="true">·</span> {accountType}
          </p>
        </div>
        <span className={styles.privacyStatus}>
          <ShieldCheck size={15} aria-hidden="true" />
          Profil {user.isProfilePrivate ? "privat" : "publik"}
        </span>
      </section>

      {settingsGroups.map(({ id, title: group }) => (
        <section className={styles.section} key={id} aria-labelledby={`settings-${id}`}>
          <div className={styles.sectionHeader}>
            <h2 id={`settings-${id}`}>{group}</h2>
          </div>
          <div className={styles.options}>
            {options.filter((option) => option.group === group).map(({ title, description, href, action, Icon }) => (
              <Link href={href} className={styles.optionCard} key={href}>
                <span className={styles.optionIcon} aria-hidden="true">
                  <Icon size={19} />
                </span>
                <span className={styles.optionCopy}>
                  <strong>{title}</strong>
                  <span>{description}</span>
                  <span className={styles.optionAction}>
                    {action} <ArrowRight size={14} aria-hidden="true" />
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
