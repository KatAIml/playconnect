import { fromDbDate } from "../domain/time.js";

/** Shapes a game for the JSON API (the "view model"). */
export function toGameSummary(g: {
  id: number; type: string; capacity: number; level: string | null; note: string | null;
  ranked?: boolean; newcomersWelcome?: boolean;
  members: { userId: number; user?: { id: number; name: string } }[];
  booking: {
    id: number; date: Date; startHour: number; status: string;
    facility: { id: number; name: string }; sport: { id: number; name: string }; host: { id: number; name: string };
  };
}) {
  return {
    id: g.id,
    bookingId: g.booking.id,
    type: g.type,
    status: g.booking.status,
    sport: g.booking.sport,
    facility: g.booking.facility,
    host: g.booking.host,
    date: fromDbDate(g.booking.date),
    startHour: g.booking.startHour,
    capacity: g.capacity,
    filled: g.members.length,
    level: g.level,
    note: g.note,
    ranked: Boolean(g.ranked),
    newcomersWelcome: Boolean(g.newcomersWelcome),
    members: g.members.map((m) => ({ id: m.userId, name: m.user?.name ?? "" })),
  };
}
