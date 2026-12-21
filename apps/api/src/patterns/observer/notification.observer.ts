import type { DomainEvent, Observer } from "./event-bus.js";
import { notificationRepo } from "../../repositories/notification.repository.js";

/** Concrete observer: turns domain events into stored in-app notifications. */
export class NotificationObserver implements Observer {
  async update(e: DomainEvent) {
    const link = "gameId" in e ? `/games/${e.gameId}` : undefined;
    switch (e.type) {
      case "request.created":
        return notificationRepo.add(e.hostId, "request", `${e.fromName} asked to join your game`, link);
      case "request.invited":
        return notificationRepo.add(e.userId, "invite", `${e.hostName} invited you to a ${e.sportName} game`, link);
      case "request.answered":
        if (e.byHost) {
          return notificationRepo.add(e.userId, "answer",
            e.accepted ? "You're in! Your join request was accepted" : "Your join request was declined", link);
        }
        return notificationRepo.add(e.hostId, "answer",
          `${e.name} ${e.accepted ? "accepted" : "declined"} your invitation`, link);
      case "game.full":
        return notificationRepo.addMany(e.memberIds, "full", "Your game is full. Game on!", link);
      case "game.reminder":
        return notificationRepo.addMany(e.memberIds, "reminder", `Reminder: ${e.label} starts in 1 hour`, link);
      case "game.result":
        await Promise.all(e.changes.map((c) => notificationRepo.add(c.userId, "result",
          `Result recorded. Your ${e.sportName} rating: ${c.before} → ${c.after} (${c.after >= c.before ? "+" : ""}${c.after - c.before})`, link)));
        return;
      case "game.notFull":
        return notificationRepo.add(e.hostId, "not-full",
          `${e.label} is ${e.filled}/${e.capacity}. Keep waiting, invite suggested players, or cancel to release the slot.`, link);
      case "booking.cancelled":
        if (e.memberIds.length === 0) return;
        if (!e.byStaff) return notificationRepo.addMany(e.memberIds, "cancelled", "The host cancelled a game you were in. The slot is free again.");
        return notificationRepo.addMany(e.memberIds, "closed",
          `Your booking was cancelled by the Sports Center${e.reason ? `: ${e.reason}` : ""}. You get a full refund.`);
      default:
        return;
    }
  }
}
