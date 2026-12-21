import type { DateStr } from "./time.js";

/** State of one hour on a facility's grid (FR-05). */
export type SlotState = "FREE" | "BOOKED" | "TEAM" | "CLOSED" | "PAST";

export interface SlotFacts {
  hour: number;
  isPast: boolean;
  teamLabel?: string; // protected official-team period
  blockReason?: string; // closed by staff
  booked: boolean;
}

/** Availability is computed, not typed: open hours minus team periods, blocks and bookings. */
export function slotState(f: SlotFacts): SlotState {
  if (f.isPast) return "PAST";
  if (f.blockReason) return "CLOSED";
  if (f.teamLabel) return "TEAM";
  if (f.booked) return "BOOKED";
  return "FREE";
}

/** FR-08: weekly cap. Returns how many bookings are left this week. */
export function bookingsLeft(bookedThisWeek: number, weeklyCap: number): number {
  return Math.max(0, weeklyCap - bookedThisWeek);
}

export interface WindowCheck {
  date: DateStr;
  today: DateStr;
  daysAhead: number; // date - today
  maxDaysAhead: number;
}

/** Students can book from today up to maxDaysAhead days ahead (inclusive). */
export function withinBookingWindow({ daysAhead, maxDaysAhead }: WindowCheck): boolean {
  return daysAhead >= 0 && daysAhead <= maxDaysAhead;
}
