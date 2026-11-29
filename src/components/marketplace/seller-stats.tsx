import { Bookmark, DollarSign, Eye, MessageCircle, Package, PackageX, Tag } from "lucide-react";
import type { InsightStats, SellerStats } from "@/modules/marketplace/seller-types";
import styles from "./seller.module.css";

function formatCount(value: number) {
  return value.toLocaleString("id-ID");
}

export function WideStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <li className={styles.statCardWide}>
      <span className={styles.statIcon} aria-hidden="true">{icon}</span>
      <span className={`${styles.statBody} ${styles.statLabel}`}>{label}</span>
      <span className={styles.statValue}>{formatCount(value)}</span>
    </li>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <li className={styles.statCard}>
      <span className={styles.statTop}>
        <span className={styles.statIcon} aria-hidden="true">{icon}</span>
        <span className={styles.statValue}>{formatCount(value)}</span>
      </span>
      <span className={styles.statLabel}>{label}</span>
    </li>
  );
}

export function SellerSynopsis({ stats }: { stats: SellerStats }) {
  return (
    <>
      <h2 className={styles.sectionHeading}>Sinopsis</h2>
      <ul className={`${styles.statGrid} ${styles.statGridOne}`}>
        <WideStat icon={<MessageCircle size={22} />} label="Obrolan Yang Perlu Dijawab" value={stats.pendingChats} />
        <WideStat icon={<DollarSign size={22} />} label="Jumlah Penjualan" value={stats.totalSales} />
      </ul>

      <h2 className={styles.sectionHeading}>Tawaran Anda</h2>
      <ul className={`${styles.statGrid} ${styles.statGrid3}`}>
        <StatCard icon={<Tag size={22} />} label="Produk Aktif" value={stats.activeCount} />
        <StatCard icon={<Package size={22} />} label="Produk Terjual" value={stats.soldCount} />
        <StatCard icon={<PackageX size={22} />} label="Produk Non Aktif" value={stats.inactiveCount} />
      </ul>
    </>
  );
}

type InsightProps = {
  data: InsightStats;
  heading?: string;
  /** Tampilkan deskripsi tiap angka (versi detail tawaran). */
  detailed?: boolean;
};

// Angka dihitung seumur tawaran dari data nyata (kunjungan, tawaran langsung, jumlah simpan).
export function InsightPanel({ data, heading = "Insight Marketplace", detailed = false }: InsightProps) {
  const rows = [
    { icon: <Eye size={22} />, label: "Mengklik Penjualan", value: data.views, text: "Jumlah kunjungan ke halaman detail barang anda oleh pengguna lain." },
    { icon: <Tag size={22} />, label: "Tawaran Langsung", value: data.directOffers, text: "Jumlah tawaran harga langsung yang masuk untuk barang anda." },
    { icon: <Bookmark size={22} />, label: "Tawaran Disimpan", value: data.saved, text: "Jumlah pengguna yang menyimpan tawaran barang anda." },
  ];

  return (
    <>
      <div className={styles.insightHead}>
        <h2 className={styles.sectionHeading}>{heading}</h2>
        <span className={styles.statLabel}>Seluruh waktu</span>
      </div>

      {detailed ? (
        <ul className={`${styles.statGrid} ${styles.statGridOne}`}>
          {rows.map((row) => (
            <li key={row.label} className={styles.statCard}>
              <span className={styles.statTop}>
                <span className={styles.statIcon} aria-hidden="true">{row.icon}</span>
                <span className={styles.statValue}>{formatCount(row.value)}</span>
              </span>
              <span className={styles.statLabel}>{row.label}</span>
              <p className={styles.statDescription}>{row.text}</p>
            </li>
          ))}
        </ul>
      ) : (
        <ul className={`${styles.statGrid} ${styles.statGrid3}`}>
          {rows.map((row) => (
            <StatCard key={row.label} icon={row.icon} label={row.label} value={row.value} />
          ))}
        </ul>
      )}
    </>
  );
}
