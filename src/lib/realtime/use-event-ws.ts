"use client";

import { useEffect, useRef, useState } from "react";
import type { EventRealtimeEvent } from "./event-events";

export type EventWsStatus = "connecting" | "connected" | "reconnecting";

const BASE_RETRY_MS = 1_000;
const MAX_RETRY_MS = 15_000;

/** Subscribe to real-time event updates over WebSocket (/ws/events) with auto-reconnect. */
export function useEventWebSocket(onEvent: (event: EventRealtimeEvent) => void): EventWsStatus {
  const [status, setStatus] = useState<EventWsStatus>("connecting");
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    let disposed = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    function scheduleReconnect() {
      if (disposed) return;
      setStatus("reconnecting");
      const delay = Math.min(BASE_RETRY_MS * 2 ** attempt, MAX_RETRY_MS);
      attempt += 1;
      reconnectTimer = window.setTimeout(connect, delay);
    }

    function connect() {
      if (disposed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const url = `${protocol}//${window.location.host}/ws/events`;

      try {
        socket = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }

      socket.onopen = () => {
        if (disposed) return;
        attempt = 0;
        setStatus("connected");
      };

      socket.onmessage = (message) => {
        if (disposed || typeof message.data !== "string") return;
        try {
          const parsed = JSON.parse(message.data) as EventRealtimeEvent;
          if (!parsed || typeof parsed.type !== "string") return;
          if (parsed.type === "connected") {
            setStatus("connected");
            return;
          }
          onEventRef.current(parsed);
        } catch {
          // Ignore malformed payloads
        }
      };

      socket.onerror = () => {
        socket?.close();
      };

      socket.onclose = () => {
        if (!disposed) {
          scheduleReconnect();
        }
      };
    }

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
        socket.close();
      }
    };
  }, []);

  return status;
}
