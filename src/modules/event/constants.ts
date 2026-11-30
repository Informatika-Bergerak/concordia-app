export const EVENT_CATEGORIES = [
  "Akademik",
  "Seminar",
  "Workshop",
  "Sosial",
  "Olahraga",
  "Teknologi",
  "Kesenian",
  "Lainnya",
] as const;

export const CONCORDIA_GROUPS = [
  "Informatika Bergerak",
  "Jual Beli Barang Hilang",
  "GRUP KITA",
  "futsal",
  "ML",
  "MBAA IF",
  "Pemuda Tangguh",
  "KOS SEMINAR",
  "EVENT IIIK",
  "Freelance",
  "YKP HEBAT",
  "Pembelajaran Informatika",
  "Kuliah Umum",
];

export const EVENT_FILTERS = [
  { id: "all", label: "Semua Event" },
  { id: "upcoming", label: "Event Mendatang" },
  { id: "nearest", label: "Event Terdekat" },
  { id: "online", label: "Event Online" },
  { id: "offline", label: "Event Offline" },
  { id: "joined", label: "Event yang Saya Ikuti" },
  { id: "created", label: "Event yang Saya Buat" },
  { id: "interested", label: "Event yang Saya Like" },
] as const;

export const BRAND_COLORS = {
  primaryLight: "#F4DBDB",
  secondaryLight: "#E49F9F",
  accentRed: "#CD5656",
  primaryRed: "#B80E0E",
  darkRed: "#8A0B0B",
  maroon: "#5C0707",
  deepMaroon: "#2E0404",
};

export type EventTimeStatus = {
  key: "upcoming" | "ongoing" | "completed" | "cancelled";
  label: string;
  color: string;
};

/** Computes real-time event phase (Belum dimulai, Sedang berlangsung, Event Selesai) from schedule and status. */
export function getEventTimeStatus(
  event: { startDate: string; startTime: string; endDate: string; endTime: string; status: string },
  now: Date = new Date(),
): EventTimeStatus {
  if (event.status === "CANCELLED") {
    return { key: "cancelled", label: "Dibatalkan", color: "#DC2626" };
  }
  const startAt = new Date(`${event.startDate}T${event.startTime}:00`);
  const endAt = new Date(`${event.endDate}T${event.endTime}:00`);
  if (event.status === "COMPLETED" || now > endAt) {
    return { key: "completed", label: "Event Selesai", color: "#DC2626" };
  }
  if (event.status === "ONGOING" || (now >= startAt && now <= endAt)) {
    return { key: "ongoing", label: "Sedang berlangsung", color: "#EAB308" };
  }
  return { key: "upcoming", label: "Belum dimulai", color: "#16A34A" };
}
