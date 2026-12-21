/**
 * DESIGN PATTERN: Facade (structural)
 *
 * Booking a game touches many parts of the system: the rules table, facilities and
 * sports, the team timetable, staff closures, the weekly quota, pricing, the game
 * factory, the database transaction and the event bus. The controller should not
 * know about all of them. BookingFacade offers two simple operations, book() and
 * cancel(), and coordinates the subsystems behind them.
 */
import type { Level } from "@prisma/client";
import { facilityRepo } from "../../repositories/facility.repository.js";
import { bookingRepo } from "../../repositories/booking.repository.js";
import { gameRepo } from "../../repositories/game.repository.js";
import { ruleRepo } from "../../repositories/rule.repository.js";
import { creatorFor } from "../factory/game-creators.js";
import { eventBus } from "../observer/event-bus.js";
import { refundAmount, slotPrice } from "../../domain/pricing.js";
import { bookingsLeft, withinBookingWindow } from "../../domain/rules.js";
import { badRequest, conflict, forbidden, notFound } from "../../domain/errors.js";
import { addDays, currentHour, daysBetween, fromDbDate, hoursUntil, isDateStr, today, weekStart, weekday } from "../../domain/time.js";
import type { AuthUser } from "../../services/auth.service.js";

export interface BookInput {
  facilityId: number;
  sportId: number;
  date: string;
  startHour: number;
  type: string; // PRIVATE | MIXED | CLUB
  capacity?: number;
  level?: Level | null;
  note?: string | null;
  ranked?: boolean;
  newcomersWelcome?: boolean;
}

export const bookingFacade = {
  async book(user: AuthUser, input: BookInput) {
    const [rules, facility, sport] = await Promise.all([
      ruleRepo.get(), facilityRepo.findById(input.facilityId), facilityRepo.sportById(input.sportId),
    ]);
    if (!facility) throw notFound("Facility not found");
    if (!sport) throw notFound("Sport not found");
    if (!facility.sports.some((s) => s.sportId === sport.id)) {
      throw badRequest(`${facility.name} does not offer ${sport.name}`);
    }

    // When: inside the booking window, inside opening hours, not in the past
    if (!isDateStr(input.date)) throw badRequest("Date must look like 2026-12-21");
    const now = today();
    if (!withinBookingWindow({ date: input.date, today: now, daysAhead: daysBetween(now, input.date), maxDaysAhead: rules.maxDaysAhead })) {
      throw badRequest(`You can book from today up to ${rules.maxDaysAhead} days ahead`);
    }
    if (input.startHour < facility.openHour || input.startHour >= facility.closeHour) {
      throw badRequest(`${facility.name} is open from ${facility.openHour}:00 to ${facility.closeHour}:00`);
    }
    if (input.date === now && input.startHour <= currentHour()) throw badRequest("This time has already started");

    // Official teams have priority; staff closures win (SRS rules)
    const team = (await facilityRepo.timetableFor(facility.id, weekday(input.date)))
      .find((t) => t.startHour <= input.startHour && input.startHour < t.endHour);
    if (team) throw conflict(`This hour is reserved for ${team.label}`);
    const block = (await facilityRepo.blocksOn(facility.id, input.date)).find((b) => b.startHour === input.startHour);
    if (block) throw conflict(`Closed by the Sports Center: ${block.reason}`);

    // FR-08 weekly cap (Monday to Sunday of the booked week)
    const start = weekStart(input.date);
    const used = await bookingRepo.countHostedBetween(user.id, start, addDays(start, 6));
    if (bookingsLeft(used, rules.weeklyCap) === 0) {
      throw conflict(`You reached the limit of ${rules.weeklyCap} bookings for that week`);
    }

    const plan = creatorFor(input.type).planGame({
      capacity: input.capacity, sportDefault: sport.playersPerGame, level: input.level, note: input.note,
      ranked: input.ranked, newcomersWelcome: input.newcomersWelcome,
    });
    const booking = await bookingRepo.createWithGame({
      facilityId: facility.id, sportId: sport.id, hostId: user.id, date: input.date, startHour: input.startHour,
      price: slotPrice({ ...facility, startHour: input.startHour }), game: plan,
    });

    await eventBus.publish({ type: "booking.created", bookingId: booking.id, facilityId: facility.id, date: input.date, hostId: user.id });
    return booking;
  },

  /** FR-11: cancelling frees the slot immediately. Staff cancel with a full refund (FR-31). */
  async cancel(user: AuthUser, bookingId: number, opts: { byStaff?: boolean; reason?: string } = {}) {
    const booking = await bookingRepo.findById(bookingId);
    if (!booking) throw notFound("Booking not found");
    if (booking.status !== "CONFIRMED") throw conflict("This booking is already cancelled");
    const byStaff = Boolean(opts.byStaff) && user.role === "STAFF";
    if (!byStaff && booking.hostId !== user.id) throw forbidden("Only the host can cancel this booking");

    const date = fromDbDate(booking.date);
    const hours = hoursUntil(date, booking.startHour);
    if (!byStaff && hours < 0) throw badRequest("This game has already started");

    const rules = await ruleRepo.get();
    const refund = byStaff ? booking.price : refundAmount(booking.price, hours, rules.fullRefundHours);
    await bookingRepo.cancel(booking.id, refund);
    if (booking.game) await gameRepo.declinePending(booking.game.id);

    const memberIds = booking.game?.members.map((m) => m.userId) ?? [];
    await eventBus.publish({
      type: "booking.cancelled", bookingId: booking.id, facilityId: booking.facilityId, date,
      memberIds: byStaff ? memberIds : memberIds.filter((id) => id !== booking.hostId),
      byStaff, reason: opts.reason,
    });
    return { bookingId: booking.id, refund, price: booking.price };
  },
};
