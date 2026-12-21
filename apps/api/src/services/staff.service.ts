import { facilityRepo } from "../repositories/facility.repository.js";
import { bookingRepo } from "../repositories/booking.repository.js";
import { ruleRepo } from "../repositories/rule.repository.js";
import { reportRepo } from "../repositories/report.repository.js";
import { bookingFacade } from "../patterns/facade/booking.facade.js";
import { eventBus } from "../patterns/observer/event-bus.js";
import { badRequest, notFound } from "../domain/errors.js";
import { addDays, fromDbDate, isDateStr, today } from "../domain/time.js";
import type { AuthUser } from "./auth.service.js";

/** Sports Center staff tools (W16): closures, rules, usage data (UN-08, UN-10). */
export const staffService = {
  async overview() {
    const from = addDays(today(), -30);
    const to = addDays(today(), 7);
    const rows = await bookingRepo.between(from, to);
    const confirmed = rows.filter((b) => b.status === "CONFIRMED");
    const upcoming = confirmed.filter((b) => fromDbDate(b.date) >= today());
    const fill = confirmed.filter((b) => b.game).map((b) => b.game!.members.length / b.game!.capacity);

    const count = <K extends string>(items: typeof rows, key: (b: (typeof rows)[number]) => K) =>
      Object.entries(items.reduce<Record<string, number>>((acc, b) => { const k = key(b); acc[k] = (acc[k] ?? 0) + 1; return acc; }, {}))
        .map(([name, n]) => ({ name, count: n }))
        .sort((a, b) => b.count - a.count);

    return {
      period: { from, to },
      totals: {
        bookings: confirmed.length,
        upcoming: upcoming.length,
        cancelled: rows.length - confirmed.length,
        revenue: confirmed.reduce((s, b) => s + b.price, 0),
        avgFill: fill.length ? Math.round((fill.reduce((a, b) => a + b, 0) / fill.length) * 100) : 0,
        mixedShare: confirmed.length ? Math.round((confirmed.filter((b) => b.game?.type === "MIXED").length / confirmed.length) * 100) : 0,
      },
      byFacility: count(confirmed, (b) => b.facility.name),
      bySport: count(confirmed, (b) => b.sport.name),
      byHour: count(confirmed, (b) => `${String(b.startHour).padStart(2, "0")}:00`).sort((a, b) => a.name.localeCompare(b.name)),
      upcoming: upcoming.slice(0, 40).map((b) => ({
        bookingId: b.id, date: fromDbDate(b.date), startHour: b.startHour, facility: b.facility.name, sport: b.sport.name,
        host: b.host.name, type: b.game?.type, filled: b.game?.members.length ?? 0, capacity: b.game?.capacity ?? 0, price: b.price,
      })),
    };
  },

  /** FR-31: close a slot; a booking already there is cancelled with a full refund and its players are notified. */
  async block(staff: AuthUser, input: { facilityId: number; date: string; startHour: number; reason: string }) {
    if (!isDateStr(input.date)) throw badRequest("Date must look like 2026-12-21");
    if (input.date < today()) throw badRequest("You cannot close a slot in the past");
    const facility = await facilityRepo.findById(input.facilityId);
    if (!facility) throw notFound("Facility not found");
    if (input.startHour < facility.openHour || input.startHour >= facility.closeHour) throw badRequest("Outside opening hours");

    const block = await facilityRepo.addBlock(input.facilityId, input.date, input.startHour, input.reason.trim() || "Closed");
    const existing = await bookingRepo.findSlot(input.facilityId, input.date, input.startHour);
    let cancelled = null;
    if (existing) cancelled = await bookingFacade.cancel(staff, existing.id, { byStaff: true, reason: block.reason });
    await eventBus.publish({ type: "slot.blocked", facilityId: input.facilityId, date: input.date, startHour: input.startHour });
    return { block, cancelledBooking: cancelled };
  },

  async unblock(id: number) {
    const b = await facilityRepo.removeBlock(id).catch(() => null);
    if (!b) throw notFound("Closure not found");
    await eventBus.publish({ type: "slot.blocked", facilityId: b.facilityId, date: fromDbDate(b.date), startHour: b.startHour });
    return { removed: true };
  },

  blocks: () => facilityRepo.upcomingBlocks(today()),
  rules: () => ruleRepo.get(),
  updateRules: (data: { weeklyCap?: number; maxDaysAhead?: number; fullRefundHours?: number }) => ruleRepo.update(data),
  reports: () => reportRepo.list(),
};
