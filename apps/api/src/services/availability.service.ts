import { facilityRepo } from "../repositories/facility.repository.js";
import { bookingRepo } from "../repositories/booking.repository.js";
import { slotPrice } from "../domain/pricing.js";
import { slotState, type SlotState } from "../domain/rules.js";
import { badRequest, notFound } from "../domain/errors.js";
import { currentHour, isDateStr, today, weekday } from "../domain/time.js";

export interface SlotView {
  hour: number;
  state: SlotState;
  price: number;
  label?: string;
  game?: { id: number; type: string; sport: string; filled: number; capacity: number; host: string; mine: boolean };
}

/** FR-05: the live grid of one facility for one day. */
export const availabilityService = {
  async slots(facilityId: number, date: string, viewerId?: number): Promise<SlotView[]> {
    if (!isDateStr(date)) throw badRequest("Date must look like 2026-12-21");
    const facility = await facilityRepo.findById(facilityId);
    if (!facility) throw notFound("Facility not found");

    const [team, blocks, bookings] = await Promise.all([
      facilityRepo.timetableFor(facilityId, weekday(date)),
      facilityRepo.blocksOn(facilityId, date),
      bookingRepo.confirmedOn(facilityId, date),
    ]);
    const now = today();
    const nowHour = currentHour();

    const slots: SlotView[] = [];
    for (let hour = facility.openHour; hour < facility.closeHour; hour++) {
      const teamEntry = team.find((t) => t.startHour <= hour && hour < t.endHour);
      const block = blocks.find((b) => b.startHour === hour);
      const booking = bookings.find((b) => b.startHour === hour);
      const state = slotState({
        hour,
        isPast: date < now || (date === now && hour <= nowHour),
        teamLabel: teamEntry?.label,
        blockReason: block?.reason,
        booked: Boolean(booking),
      });
      const view: SlotView = { hour, state, price: slotPrice({ ...facility, startHour: hour }) };
      if (state === "TEAM") view.label = teamEntry!.label;
      if (state === "CLOSED") view.label = block!.reason;
      if (booking?.game) {
        const mine = booking.game.members.some((m) => m.userId === viewerId);
        view.game = {
          id: booking.game.id, type: booking.game.type, sport: booking.sport.name,
          filled: booking.game.members.length, capacity: booking.game.capacity,
          host: booking.host.name, mine,
        };
      }
      slots.push(view);
    }
    return slots;
  },
};
