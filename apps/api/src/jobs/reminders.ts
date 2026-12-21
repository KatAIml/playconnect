import { gameRepo } from "../repositories/game.repository.js";
import { eventBus } from "../patterns/observer/event-bus.js";
import { addDays, currentHour, today } from "../domain/time.js";

/**
 * Runs every minute (FR-22, FR-23):
 *  - 60 minutes before a game, remind every player
 *  - 45 minutes before a Mixed game that is not full, alert the host
 */
export async function reminderTick(now = new Date()) {
  const hour = currentHour(now);
  const nextHour = (hour + 1) % 24;
  const date = nextHour === 0 ? addDays(today(now), 1) : today(now);
  const games = await gameRepo.startingAt(date, nextHour);

  for (const g of games) {
    const label = `${g.booking.sport.name} at ${g.booking.facility.name}, ${nextHour}:00`;
    const memberIds = g.members.map((m) => m.userId);
    if (!g.reminderSentAt) {
      await gameRepo.markReminderSent(g.id);
      await eventBus.publish({ type: "game.reminder", gameId: g.id, memberIds, label });
    }
    if (g.type === "MIXED" && !g.notFullAlertSentAt && now.getUTCMinutes() >= 15 && memberIds.length < g.capacity) {
      await gameRepo.markNotFullSent(g.id);
      await eventBus.publish({ type: "game.notFull", gameId: g.id, hostId: g.booking.hostId, label, filled: memberIds.length, capacity: g.capacity });
    }
  }
}

export function startReminderJob() {
  const timer = setInterval(() => reminderTick().catch((e) => console.error("reminder job failed", e)), 60_000);
  timer.unref();
  return timer;
}
