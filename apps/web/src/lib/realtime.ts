import { useEffect } from "react";
import { io, type Socket } from "socket.io-client";
import { session } from "./api";

let socket: Socket | null = null;

/** One Socket.IO connection per tab; the server pushes "slots:changed", "game:changed", "notifications:changed". */
export function getSocket() {
  if (!socket) socket = io({ auth: { token: session.token() }, transports: ["websocket", "polling"] });
  return socket;
}

export function resetSocket() {
  socket?.disconnect();
  socket = null;
}

export function useRealtime(event: string, handler: (payload: any) => void) {
  useEffect(() => {
    const s = getSocket();
    s.on(event, handler);
    return () => { s.off(event, handler); };
  }, [event, handler]);
}
