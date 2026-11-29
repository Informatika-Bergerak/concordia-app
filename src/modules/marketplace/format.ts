export function formatRupiah(value: number): string {
  return `Rp. ${value.toLocaleString("id-ID")}`;
}

/** Format dd/mm/yyyy memakai UTC agar hasil server dan client sama. */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${date.getUTCFullYear()}`;
}

/** Ambil angka dari input teks; kosong menghasilkan null. */
export function parseDigits(input: string): number | null {
  const digits = input.replace(/\D/g, "");
  return digits === "" ? null : Number(digits);
}

const TIME_ZONE = "Asia/Jakarta";

/** Jam dan menit (WIB), mis. "14.05". */
export function formatTime(iso: string): string {
  return new Date(iso)
    .toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TIME_ZONE })
    .replace(":", ".");
}

/** Kunci hari (WIB) berbentuk yyyy-mm-dd; dipakai mengelompokkan pesan per hari. */
export function dayKey(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: TIME_ZONE });
}

/** Tanggal panjang (WIB), mis. "25 November 2026". */
export function formatLongDate(iso: string): string {
  return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: TIME_ZONE });
}

/** Waktu relatif singkat: "baru saja", "5 menit lalu", "3 jam lalu", "2 hari lalu", lalu tanggal. `now` untuk pengujian. */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const diff = Math.max(0, now.getTime() - new Date(iso).getTime());
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} hari lalu`;
  return formatDate(iso);
}
