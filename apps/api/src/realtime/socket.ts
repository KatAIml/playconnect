import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { verifyToken } from "../services/auth.service.js";

/** Socket.IO: each signed-in browser joins its own room "user:<id>" for personal updates. */
export function createSocketServer(http: HttpServer) {
  const io = new Server(http, { cors: { origin: "*" } });
  io.on("connection", (socket) => {
    const token = socket.handshake.auth?.token;
    if (typeof token === "string") {
      try { socket.join(`user:${verifyToken(token).id}`); } catch { /* anonymous: public events only */ }
    }
  });
  return io;
}
