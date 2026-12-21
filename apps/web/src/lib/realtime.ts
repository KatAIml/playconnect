import { useEffect } from "react";
import { io, type Socket } from "socket.io-client";
import { session } from "./api";

let socket: Socket | null = null;
let mode: Promise<boolean> | null = null;

/** The server says in /api/health whether a WebSocket server runs next to it (not on Vercel). */
function realtimeEnabled() {
  if (!mode) mode = fetch("/api/health").then((r) => r.json()).then((d) => Boolean(d.realtime)).catch(() => false);
  return mode;
}

/** One Socket.IO connection per tab; the server pushes "slots:changed", "game:changed", "notifications:changed". */
export function getSocket() {
  if (!socket) socket = io({ auth: { token: session.token() }, transports: ["websocket", "polling"] });
  return socket;
}

export function resetSocket() {
  socket?.disconnect();
  socket = null;
}

/**
 * Calls `handler` when the server pushes `event`. Without a WebSocket server
 * (serverless hosting), it falls back to polling: the handler runs every 15 s
 * while the tab is visible, with no payload, meaning "refresh".
 */
export function useRealtime(event: string, handler: (payload?: any) => void) {
  useEffect(() => {
    let off = () => {};
    let cancelled = false;
    realtimeEnabled().then((on) => {
      if (cancelled) return;
      if (on) {
        const s = getSocket();
        s.on(event, handler);
        off = () => { s.off(event, handler); };
      } else {
        const id = window.setInterval(() => { if (document.visibilityState === "visible") handler(); }, 15_000);
        off = () => window.clearInterval(id);
      }
    });
    return () => { cancelled = true; off(); };
  }, [event, handler]);
}
