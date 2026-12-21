import { Prisma, type GameType, type Level } from "@prisma/client";
import { prisma } from "../data/prisma.js";
import { toDbDate } from "../domain/time.js";
import { conflict } from "../domain/errors.js";

const gameInclude = {
  facility: { select: { id: true, name: true } },
  sport: { select: { id: true, name: true } },
  host: { select: { id: true, name: true } },
  game: { include: { members: { include: { user: { select: { id: true, name: true } } } } } },
} satisfies Prisma.BookingInclude;

export type BookingWithGame = Prisma.BookingGetPayload<{ include: typeof gameInclude }>;

export const bookingRepo = {
  confirmedOn: (facilityId: number, date: string) =>
    prisma.booking.findMany({
      where: { facilityId, date: toDbDate(date), status: "CONFIRMED" },
      include: gameInclude,
    }),

  findById: (id: number) => prisma.booking.findUnique({ where: { id }, include: gameInclude }),

  findSlot: (facilityId: number, date: string, startHour: number) =>
    prisma.booking.findFirst({
      where: { facilityId, date: toDbDate(date), startHour, status: "CONFIRMED" },
      include: gameInclude,
    }),

  countHostedBetween: (hostId: number, from: string, to: string) =>
    prisma.booking.count({
      where: { hostId, status: "CONFIRMED", date: { gte: toDbDate(from), lte: toDbDate(to) } },
    }),

  /**
   * Inserts the booking, its game and the host as first player in ONE transaction.
   * If another student got the slot first, the partial unique index rejects the insert
   * (Postgres 23505 -> Prisma P2002) and we answer 409.
   */
  createWithGame: async (b: {
    facilityId: number; sportId: number; hostId: number; date: string; startHour: number; price: number;
    game: { type: GameType; capacity: number; level: Level | null; note: string | null; ranked: boolean; newcomersWelcome: boolean };
  }) => {
    try {
      return await prisma.booking.create({
        data: {
          facilityId: b.facilityId, sportId: b.sportId, hostId: b.hostId,
          date: toDbDate(b.date), startHour: b.startHour, price: b.price,
          game: { create: { ...b.game, members: { create: { userId: b.hostId } } } },
        },
        include: gameInclude,
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw conflict("Sorry, someone just booked this slot. Please pick another time.");
      }
      throw err;
    }
  },

  cancel: (id: number, refund: number) =>
    prisma.booking.update({ where: { id }, data: { status: "CANCELLED", refund, cancelledAt: new Date() } }),

  /** Bookings the user plays in (as host or member), newest first. */
  forPlayer: (userId: number) =>
    prisma.booking.findMany({
      where: { OR: [{ hostId: userId }, { game: { members: { some: { userId } } } }] },
      include: gameInclude,
      orderBy: [{ date: "desc" }, { startHour: "desc" }],
      take: 50,
    }),

  between: (from: string, to: string) =>
    prisma.booking.findMany({
      where: { date: { gte: toDbDate(from), lte: toDbDate(to) } },
      include: gameInclude,
      orderBy: [{ date: "asc" }, { startHour: "asc" }],
    }),
};
