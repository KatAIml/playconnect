import type { Server } from "socket.io";
import type { DomainEvent, Observer } from "./event-bus.js";

/** Concrete observer: pushes live updates to the browsers (Socket.IO rooms). */
export class RealtimeObserver implements Observer {
  constructor(private io: Server) {}

  update(e: DomainEvent) {
    switch (e.type) {
      case "booking.created":
      case "booking.cancelled":
      case "slot.blocked":
        // everyone looking at this facility's grid refreshes it (FR-05 live grid)
        this.io.emit("slots:changed", { facilityId: e.facilityId, date: e.date });
        break;
    }
    // tell the affected users to refresh their notification badge
    for (const userId of recipients(e)) this.io.to(`user:${userId}`).emit("notifications:changed");
    if ("gameId" in e) this.io.emit("game:changed", { gameId: e.gameId });
  }
}

function recipients(e: DomainEvent): number[] {
  switch (e.type) {
    case "request.created": return [e.hostId];
    case "request.invited": return [e.userId];
    case "request.answered": return [e.byHost ? e.userId : e.hostId];
    case "game.full":
    case "game.reminder": return e.memberIds;
    case "game.notFull": return [e.hostId];
    case "game.result": return e.changes.map((c) => c.userId);
    case "booking.cancelled": return e.memberIds;
    default: return [];
  }
}
