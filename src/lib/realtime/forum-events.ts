import type { ForumRealtimeEvent } from "./forum-types";

export type ForumEventMeta = {
  targetUserId?: number;
};

type ForumEventListener = (event: ForumRealtimeEvent, meta?: ForumEventMeta) => void;

const globalBus = globalThis as typeof globalThis & {
  __concordiaForumListeners?: Set<ForumEventListener>;
};

function getListeners(): Set<ForumEventListener> {
  if (!globalBus.__concordiaForumListeners) {
    globalBus.__concordiaForumListeners = new Set<ForumEventListener>();
  }
  return globalBus.__concordiaForumListeners;
}

/** Subscribe a listener (such as the WebSocket server) to all forum realtime events. */
export function subscribeForumEvents(listener: ForumEventListener): () => void {
  const listeners = getListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Broadcast a forum mutation event to every connected realtime listener. */
export function emitForumEvent(event: ForumRealtimeEvent, meta?: ForumEventMeta): void {
  for (const listener of getListeners()) {
    try {
      listener(event, meta);
    } catch (error) {
      console.error("[forum-ws] Listener error:", (error as Error).message);
    }
  }
}
