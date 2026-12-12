"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { useEventWebSocket } from "@/lib/realtime/use-event-ws";
import { moderateEventAction } from "@/modules/event/actions";
import type { PendingEventItem } from "@/modules/event/types";

function formatCreatedAt(iso: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));
}

function formatScheduleDate(dateStr: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${dateStr}T00:00:00Z`));
}

function formatEventSchedule(event: PendingEventItem) {
  const start = formatScheduleDate(event.startDate);
  const end = formatScheduleDate(event.endDate);
  if (event.startDate === event.endDate) {
    return `${start}, ${event.startTime} - ${event.endTime} WIB`;
  }
  return `${start} ${event.startTime} - ${end} ${event.endTime} WIB`;
}

export function EventModerationList({ initialEvents }: { initialEvents: PendingEventItem[] }) {
  const router = useRouter();
  const [events, setEvents] = useState<PendingEventItem[]>(initialEvents);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEvents(initialEvents);
  }, [initialEvents]);

  useEventWebSocket((event) => {
    if (event.type === "event.moderation" || event.type === "event.created") {
      router.refresh();
    }
  });

  async function handleDecision(eventId: number, decision: "APPROVED" | "REJECTED") {
    setBusyId(eventId);
    setError(null);
    const result = await moderateEventAction({ eventId, decision });
    setBusyId(null);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setEvents((prev) => prev.filter((item) => item.id !== eventId));
    router.refresh();
  }

  if (events.length === 0) {
    return <div className="notice">Tidak ada pengajuan event yang menunggu konfirmasi.</div>;
  }

  return (
    <div>
      {error && <p className="error" style={{ marginBottom: 16 }}>{error}</p>}
      <div className="grid">
        {events.map((event) => {
          const isBusy = busyId === event.id;
          return (
            <article className="card" key={event.id} style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14 }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
                  <span className="badge">{event.category} • {event.isOnline ? "Online" : "Offline"}</span>
                </div>
                <h3 style={{ margin: "0 0 8px" }}>{event.title}</h3>
                <p style={{ marginBottom: 4 }}><strong>Pembuat:</strong> {event.creatorName} (@{event.creatorUsername})</p>
                <p style={{ marginBottom: 4 }}><strong>Dibuat:</strong> {formatCreatedAt(event.createdAt)} WIB</p>
                <p style={{ marginBottom: 4 }}><strong>Jadwal:</strong> {formatEventSchedule(event)}</p>
                <p><strong>Lokasi:</strong> {event.location}</p>
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleDecision(event.id, "APPROVED")}
                  aria-label={`Setujui event ${event.title}`}
                  title="Setujui event ke publik"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 38,
                    height: 38,
                    borderRadius: 8,
                    border: "1px solid #16a34a",
                    background: "#ecfdf5",
                    color: "#15803d",
                    cursor: isBusy ? "not-allowed" : "pointer",
                    opacity: isBusy ? 0.6 : 1,
                  }}
                >
                  <Check size={18} strokeWidth={2.5} />
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleDecision(event.id, "REJECTED")}
                  aria-label={`Tolak event ${event.title}`}
                  title="Tolak event"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 38,
                    height: 38,
                    borderRadius: 8,
                    border: "1px solid #dc2626",
                    background: "#fef2f2",
                    color: "#b91c1c",
                    cursor: isBusy ? "not-allowed" : "pointer",
                    opacity: isBusy ? 0.6 : 1,
                  }}
                >
                  <X size={18} strokeWidth={2.5} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
