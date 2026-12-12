export type EventRealtimeEvent = {
  type:
    | "connected"
    | "event.created"
    | "event.updated"
    | "event.cancelled"
    | "event.deleted"
    | "event.participation"
    | "event.interest"
    | "event.moderation";
  eventId?: number;
  groupId?: number | null;
};

type EventUpdateListener = (event: EventRealtimeEvent) => void;

const globalBus = globalThis as typeof globalThis & {
  __concordiaEventListeners?: Set<EventUpdateListener>;
};

function getListeners(): Set<EventUpdateListener> {
  if (!globalBus.__concordiaEventListeners) {
    globalBus.__concordiaEventListeners = new Set<EventUpdateListener>();
  }
  return globalBus.__concordiaEventListeners;
}

/** Subscribe a listener (such as the WebSocket server) to all event realtime updates. */
export function subscribeEventUpdates(listener: EventUpdateListener): () => void {
  const listeners = getListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Broadcast an event mutation to every connected realtime listener. */
export function emitEventUpdate(event: EventRealtimeEvent): void {
  for (const listener of getListeners()) {
    try {
      listener(event);
    } catch (error) {
      console.error("[event-ws] Listener error:", (error as Error).message);
    }
  }
}
