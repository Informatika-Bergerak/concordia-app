"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toggleEventInterestAction, toggleEventParticipationAction } from "@/modules/event/actions";
import { useEventWebSocket } from "@/lib/realtime/use-event-ws";
import type { EventItem } from "@/modules/event/types";
import { EventCard } from "./event-card";
import { EventDetailModal } from "./event-detail-modal";
import { ShareEventModal } from "./share-event-modal";
import styles from "./event.module.css";

type LikedEventsSectionProps = {
  initialEvents: EventItem[];
  joinedGroups: { id: number; name: string }[];
  currentUserId: number;
};

/** Displays events liked by the current user on the /disukai page with join/like/detail interactions. */
export function LikedEventsSection({ initialEvents, joinedGroups, currentUserId }: LikedEventsSectionProps) {
  const [events, setEvents] = useState<EventItem[]>(initialEvents);
  const [detailEventId, setDetailEventId] = useState<string | null>(null);
  const [sharingEvent, setSharingEvent] = useState<EventItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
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

  function showToast(msg: string) {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  }

  async function handleJoinToggle(event: EventItem) {
    const result = await toggleEventParticipationAction({ eventId: Number(event.id) });
    if (!result.ok) return showToast(result.error);
    setEvents((prev) =>
      prev.map((item) =>
        item.id === event.id
          ? {
              ...item,
              participants: result.joined
                ? [...item.participants, currentUserId]
                : item.participants.filter((id) => id !== currentUserId),
            }
          : item,
      ),
    );
    showToast(result.joined ? "Berhasil bergabung ke event!" : "Anda batal bergabung dari event.");
  }

  async function handleLikeToggle(event: EventItem) {
    const result = await toggleEventInterestAction({ eventId: Number(event.id) });
    if (!result.ok) return showToast(result.error);
    if (!result.interested) {
      setEvents((prev) => prev.filter((item) => item.id !== event.id));
      if (detailEventId === event.id) setDetailEventId(null);
      showToast("Like pada event dibatalkan.");
      router.refresh();
    }
  }

  function handleShare(event: EventItem) {
    setSharingEvent(event);
  }

  const activeDetailEvent = detailEventId ? events.find((item) => item.id === detailEventId) ?? null : null;

  if (events.length === 0) {
    return null;
  }

  return (
    <>
      <div className={styles.eventGrid}>
        {events.map((evt) => (
          <EventCard
            key={evt.id}
            event={evt}
            currentUserId={currentUserId}
            onJoinToggle={handleJoinToggle}
            onInterestedToggle={handleLikeToggle}
            onCardClick={(item) => setDetailEventId(item.id)}
          />
        ))}
      </div>

      {activeDetailEvent && (
        <EventDetailModal
          event={activeDetailEvent}
          currentUserId={currentUserId}
          onClose={() => setDetailEventId(null)}
          onJoinToggle={handleJoinToggle}
          onInterestedToggle={handleLikeToggle}
          onShare={handleShare}
          onReport={(event) => {
            const params = new URLSearchParams({
              eventTitle: event.title,
              eventLocation: event.title,
              eventDate:
                event.startDate <= new Date().toISOString().slice(0, 10)
                  ? event.startDate
                  : new Date().toISOString().slice(0, 10),
              eventId: event.id,
            });
            router.push(`/laporan/baru?${params.toString()}`);
          }}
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

      {toastMessage && (
        <div className={styles.toast}>
          <span>{toastMessage}</span>
        </div>
      )}
    </>
  );
}
