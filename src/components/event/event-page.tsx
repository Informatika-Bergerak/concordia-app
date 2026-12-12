"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Search, Calendar } from "lucide-react";
import { EVENT_FILTERS } from "@/modules/event/constants";
import { createEventAction, updateEventAction, cancelEventAction, deleteEventAction, toggleEventParticipationAction, toggleEventInterestAction } from "@/modules/event/actions";
import { useEventWebSocket } from "@/lib/realtime/use-event-ws";
import type { EventItem } from "@/modules/event/types";
import { EventToolbar } from "./event-toolbar";
import { EventCard } from "./event-card";
import { CreateEventModal } from "./create-event-modal";
import { ManageEventModal } from "./manage-event-modal";
import { EditEventModal } from "./edit-event-modal";
import { EventDetailModal } from "./event-detail-modal";
import { CancelEventModal } from "./cancel-event-modal";
import { DeleteEventModal } from "./delete-event-modal";
import { ShareEventModal } from "./share-event-modal";
import styles from "./event.module.css";

type EventPageProps = {
  initialEvents: EventItem[];
  joinedGroups: { id: number; name: string }[];
  initialEventId?: string | null;
  currentUser: {
    id: number;
    name: string;
    fotoProfil: string | null;
    jurusan: string | null;
    role: string;
  };
};

export function EventPage({ initialEvents, joinedGroups, initialEventId = null, currentUser }: EventPageProps) {
  const [events, setEvents] = useState<EventItem[]>(initialEvents);
  const [, setTimeTick] = useState(0);
  const router = useRouter();

  useEffect(() => {
    setEvents(initialEvents);
  }, [initialEvents]);

  useEffect(() => {
    const id = window.setInterval(() => setTimeTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEventWebSocket(() => {
    router.refresh();
  });

  function refreshEvents() {
    router.refresh();
  }

  const [query, setQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<string>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Modals state
  const [modalCreateOpen, setModalCreateOpen] = useState(false);
  const [modalManageOpen, setModalManageOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [detailEvent, setDetailEvent] = useState<EventItem | null>(() =>
    initialEventId ? initialEvents.find((item) => item.id === initialEventId) ?? null : null,
  );
  const [cancellingEvent, setCancellingEvent] = useState<EventItem | null>(null);
  const [deletingEvent, setDeletingEvent] = useState<EventItem | null>(null);
  const [sharingEvent, setSharingEvent] = useState<EventItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  function showToast(msg: string) {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  }

  // Filtering logic
  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    const todayStr = new Date().toISOString().split("T")[0];

    return events.filter((evt) => {
      // Date filter match
      if (selectedDate) {
        if (!(evt.startDate <= selectedDate && evt.endDate >= selectedDate)) {
          return false;
        }
      }

      // Search query match
      if (q) {
        const matches = [
          evt.title,
          evt.description,
          evt.location,
          evt.creatorName,
          evt.category,
          evt.groupName || "",
        ].some((v) => v.toLowerCase().includes(q));
        if (!matches) return false;
      }

      // Filter category match
      switch (selectedFilter) {
        case "upcoming":
          return evt.status === "UPCOMING" && evt.startDate >= todayStr;
        case "nearest":
          return evt.startDate >= todayStr;
        case "online":
          return evt.isOnline;
        case "offline":
          return !evt.isOnline;
        case "joined":
          return evt.participants.includes(currentUser.id);
        case "created":
          return evt.creatorId === currentUser.id;
        case "interested":
          return evt.interested.includes(currentUser.id);
        default:
          return true;
      }
    });
  }, [events, query, selectedFilter, selectedDate, currentUser.id]);

  // Handlers
  async function handleCreate(newEvent: EventItem) {
    const result = await createEventAction({ ...newEvent, startDate: newEvent.startDate, endDate: newEvent.endDate });
    if (!result.ok) return showToast(result.error);
    setModalCreateOpen(false);
    showToast(
      result.pendingModeration
        ? "Pengajuan event dikirim! Menunggu konfirmasi admin/moderator sebelum tampil ke publik."
        : "Event berhasil dibuat dan dipublikasikan!",
    );
    refreshEvents();
  }

  async function handleUpdate(updatedEvent: EventItem) {
    const result = await updateEventAction({ eventId: Number(updatedEvent.id), ...updatedEvent, groupName: updatedEvent.groupName ?? null });
    if (!result.ok) return showToast(result.error);
    setEditingEvent(null);
    showToast("Event berhasil diperbarui!");
    refreshEvents();
  }

  async function handleCancelConfirm() {
    if (!cancellingEvent) return;
    const result = await cancelEventAction({ eventId: Number(cancellingEvent.id) });
    if (!result.ok) return showToast(result.error);
    setCancellingEvent(null);
    showToast("Event berhasil dibatalkan.");
    refreshEvents();
  }

  async function handleDeleteConfirm() {
    if (!deletingEvent) return;
    const result = await deleteEventAction({ eventId: Number(deletingEvent.id) });
    if (!result.ok) return showToast(result.error);
    setDeletingEvent(null);
    showToast("Event berhasil dihapus.");
    refreshEvents();
  }

  async function handleJoinToggle(event: EventItem) {
    const result = await toggleEventParticipationAction({ eventId: Number(event.id) });
    if (!result.ok) return showToast(result.error);
    setEvents((prev) => prev.map((item) => item.id === event.id ? { ...item, participants: result.joined ? [...item.participants, currentUser.id] : item.participants.filter((id) => id !== currentUser.id) } : item));
    showToast(result.joined ? "Berhasil bergabung ke event!" : "Anda batal bergabung dari event.");
  }

  async function handleInterestedToggle(event: EventItem) {
    const result = await toggleEventInterestAction({ eventId: Number(event.id) });
    if (!result.ok) return showToast(result.error);
    setEvents((prev) => prev.map((item) => item.id === event.id ? { ...item, interested: result.interested ? [...item.interested, currentUser.id] : item.interested.filter((id) => id !== currentUser.id) } : item));
    showToast(result.interested ? "Event ditambahkan ke halaman Like." : "Like pada event dibatalkan.");
  }

  function handleShare(event: EventItem) {
    setSharingEvent(event);
  }

  const activeDetailEvent = detailEvent
    ? events.find((item) => item.id === detailEvent.id) ?? null
    : null;

  return (
    <div className={styles.container}>
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Event Kampus</h1>
        <p className={styles.pageSub}>
          Temukan, ikuti, dan selenggarakan berbagai kegiatan menarik di lingkungan Concordia.
        </p>
      </header>

      {/* Toolbar */}
      <EventToolbar
        showFilters={showFilters}
        onToggleFilters={() => setShowFilters((v) => !v)}
        onCreateClick={() => {
          if (currentUser.role !== "ADMIN") setModalCreateOpen(true);
        }}
        onManageClick={() => setModalManageOpen(true)}
        canCreateEvent={currentUser.role !== "ADMIN"}
        selectedDate={selectedDate}
        onSelectDate={(date) => setSelectedDate(date)}
        events={events}
      />

      {/* Active Date Filter Notice */}
      {selectedDate && (
        <div className={styles.activeFilterNotice}>
          <span>Menampilkan event pada tanggal {selectedDate}</span>
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={() => setSelectedDate(null)}
            style={{ fontSize: "12px", padding: "4px 12px" }}
          >
            Hapus Filter Tanggal
          </button>
        </div>
      )}

      {/* Filter and Search Panel */}
      {showFilters && (
        <div className={styles.filterPanel}>
          <div className={styles.searchBox}>
            <Search size={18} color="#8A0B0B" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari event berdasarkan nama, lokasi, kategori, atau pembuat..."
            />
          </div>

          <div className={styles.filterChips} role="group" aria-label="Filter Event">
            {EVENT_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={styles.chip}
                aria-pressed={selectedFilter === f.id}
                onClick={() => setSelectedFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={() => {
                setQuery("");
                setSelectedFilter("all");
                setSelectedDate(null);
              }}
              style={{ fontSize: "12px", padding: "6px 12px" }}
            >
              Reset Filter
            </button>
          </div>
        </div>
      )}

      {/* Event List */}
      {filteredEvents.length === 0 ? (
        <div className={styles.emptyState}>
          <Calendar size={56} color="#CD5656" style={{ margin: "0 auto" }} />
          <h3 className={styles.emptyTitle}>Tidak ada event yang ditemukan</h3>
          <p className={styles.emptySub}>Coba ubah kata kunci pencarian, tanggal, atau filter yang digunakan.</p>
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={() => {
              setQuery("");
              setSelectedFilter("all");
              setSelectedDate(null);
            }}
          >
            Reset Pencarian
          </button>
        </div>
      ) : (
        <div className={styles.eventGrid}>
          {filteredEvents.map((evt) => (
            <EventCard
              key={evt.id}
              event={evt}
              currentUserId={currentUser.id}
              onJoinToggle={handleJoinToggle}
              onInterestedToggle={handleInterestedToggle}
              onCardClick={(e) => setDetailEvent(e)}
            />
          ))}
        </div>
      )}

      {/* Modals */}
      {modalCreateOpen && currentUser.role !== "ADMIN" && (
        <CreateEventModal
          currentUser={currentUser}
          joinedGroups={joinedGroups}
          onClose={() => setModalCreateOpen(false)}
          onCreated={handleCreate}
        />
      )}

      {modalManageOpen && (
        <ManageEventModal
          events={events}
          currentUserId={currentUser.id}
          onClose={() => setModalManageOpen(false)}
          onEdit={(e) => setEditingEvent(e)}
          onCancel={(e) => setCancellingEvent(e)}
          onDelete={(e) => setDeletingEvent(e)}
          onShare={handleShare}
          onToggleInterested={handleInterestedToggle}
          showToast={showToast}
        />
      )}

      {editingEvent && (
        <EditEventModal
          event={editingEvent}
          onClose={() => setEditingEvent(null)}
          onUpdated={handleUpdate}
        />
      )}

      {activeDetailEvent && (
        <EventDetailModal
          event={activeDetailEvent}
          currentUserId={currentUser.id}
          onClose={() => setDetailEvent(null)}
          onJoinToggle={handleJoinToggle}
          onInterestedToggle={handleInterestedToggle}
          onShare={handleShare}
          onReport={(event) => {
            const params = new URLSearchParams({
              eventTitle: event.title,
              eventLocation: event.title,
              eventDate: event.startDate <= new Date().toISOString().slice(0, 10) ? event.startDate : new Date().toISOString().slice(0, 10),
              eventId: event.id,
            });
            router.push(`/laporan/baru?${params.toString()}`);
          }}
        />
      )}

      {cancellingEvent && (
        <CancelEventModal
          event={cancellingEvent}
          onClose={() => setCancellingEvent(null)}
          onConfirm={handleCancelConfirm}
        />
      )}

      {deletingEvent && (
        <DeleteEventModal
          event={deletingEvent}
          currentUserId={currentUser.id}
          currentUserRole={currentUser.role}
          onClose={() => setDeletingEvent(null)}
          onConfirm={handleDeleteConfirm}
          showToast={showToast}
        />
      )}

      {sharingEvent && (
        <ShareEventModal
          event={sharingEvent}
          joinedGroups={joinedGroups}
          onClose={() => setSharingEvent(null)}
          onSuccess={showToast}
          onError={showToast}
        />
      )}

      {/* Toast */}
      {toastMessage && (
        <div className={styles.toast}>
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
