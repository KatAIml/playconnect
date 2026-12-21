import type { Assistant } from "../patterns/adapter/ai/assistant.js";
import { LocalAssistant } from "../patterns/adapter/ai/local.adapter.js";
import { facilityRepo } from "../repositories/facility.repository.js";
import { availabilityService } from "./availability.service.js";
import { gameService } from "./game.service.js";
import { badRequest, forbidden } from "../domain/errors.js";
import { today, weekday } from "../domain/time.js";
import type { AuthUser } from "./auth.service.js";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The assistant in use: the local, simulated one (no external AI service). */
const assistant: Assistant = new LocalAssistant();

export const assistantService = {
  /** "padel tonight after 7, intermediate" -> filters -> open games and free courts. */
  async search(user: AuthUser, query: string) {
    if (!query.trim()) throw badRequest("Type what you want to play");
    const t = today();
    const filters = await assistant.parseSearch(query, { today: t, weekday: WEEKDAYS[weekday(t)] });
    const source = assistant.name;

    const games = (await gameService.board(user, filters)).slice(0, 6);

    const date = filters.date ?? t;
    const facilities = (await facilityRepo.list()).filter(
      (f) => !filters.sport || f.sports.some((s) => s.sport.name === filters.sport),
    );
    const freeSlots = [];
    for (const f of facilities) {
      const slots = await availabilityService.slots(f.id, date, user.id);
      for (const s of slots) {
        if (s.state !== "FREE") continue;
        if (filters.afterHour != null && s.hour < filters.afterHour) continue;
        if (filters.beforeHour != null && s.hour > filters.beforeHour) continue;
        freeSlots.push({ facilityId: f.id, facility: f.name, date, hour: s.hour, price: s.price });
      }
    }
    freeSlots.sort((a, b) => a.hour - b.hour || a.facility.localeCompare(b.facility));
    return { filters, source, games, freeSlots: freeSlots.slice(0, 8) };
  },

  /** A ready-to-send invitation for the host's game. */
  async inviteMessage(user: AuthUser, gameId: number) {
    const g = await gameService.detail(user, gameId);
    if (!g.isHost) throw forbidden("Only the host can write invitations");
    const value = await assistant.inviteMessage({
      hostName: user.name, sport: g.sport.name, facility: g.facility.name, date: g.date, hour: g.startHour,
      filled: g.filled, capacity: g.capacity, level: g.level,
    });
    return { message: value, source: assistant.name };
  },
};
