import type { Prisma, RequestStatus } from "@prisma/client";
import { prisma } from "../data/prisma.js";
import { toDbDate } from "../domain/time.js";

const detailInclude = {
  booking: {
    include: {
      facility: { select: { id: true, name: true } },
      sport: { select: { id: true, name: true } },
      host: { select: { id: true, name: true } },
    },
  },
  members: { include: { user: { select: { id: true, name: true, newToAui: true, interests: { select: { sportId: true, level: true } }, ratings: { select: { sportId: true, rating: true } } } } } },
  result: true,
  requests: { include: { user: { select: { id: true, name: true, interests: { select: { sportId: true, level: true } } } } }, orderBy: { createdAt: "asc" } },
} satisfies Prisma.GameInclude;

export type GameDetail = Prisma.GameGetPayload<{ include: typeof detailInclude }>;

export const gameRepo = {
  detail: (id: number) => prisma.game.findUnique({ where: { id }, include: detailInclude }),

  /** Open Mixed games from a date on, not cancelled (FR-12). */
  openMixedFrom: (from: string, to: string) =>
    prisma.game.findMany({
      where: {
        type: "MIXED",
        booking: { status: "CONFIRMED", date: { gte: toDbDate(from), lte: toDbDate(to) } },
      },
      include: detailInclude,
      orderBy: [{ booking: { date: "asc" } }, { booking: { startHour: "asc" } }],
    }),

  /** Games in confirmed bookings on a date and hour (for reminders). */
  startingAt: (date: string, startHour: number) =>
    prisma.game.findMany({
      where: { booking: { status: "CONFIRMED", date: toDbDate(date), startHour } },
      include: detailInclude,
    }),

  markReminderSent: (id: number) => prisma.game.update({ where: { id }, data: { reminderSentAt: new Date() } }),
  markNotFullSent: (id: number) => prisma.game.update({ where: { id }, data: { notFullAlertSentAt: new Date() } }),

  addMember: (gameId: number, userId: number) =>
    prisma.gameMember.upsert({
      where: { gameId_userId: { gameId, userId } },
      create: { gameId, userId },
      update: {},
    }),

  removeMember: (gameId: number, userId: number) =>
    prisma.gameMember.deleteMany({ where: { gameId, userId } }),

  findRequest: (id: number) =>
    prisma.joinRequest.findUnique({ where: { id }, include: { game: { include: detailInclude } } }),

  requestFor: (gameId: number, userId: number) =>
    prisma.joinRequest.findUnique({ where: { gameId_userId: { gameId, userId } } }),

  upsertRequest: (gameId: number, userId: number, status: RequestStatus, message: string | null) =>
    prisma.joinRequest.upsert({
      where: { gameId_userId: { gameId, userId } },
      create: { gameId, userId, status, message },
      update: { status, message, createdAt: new Date() },
    }),

  setRequestStatus: (id: number, status: RequestStatus) =>
    prisma.joinRequest.update({ where: { id }, data: { status } }),

  /** Accepting a request and adding the player happen together or not at all. */
  acceptRequest: (id: number, gameId: number, userId: number) =>
    prisma.$transaction([
      prisma.joinRequest.update({ where: { id }, data: { status: "ACCEPTED" } }),
      prisma.gameMember.upsert({ where: { gameId_userId: { gameId, userId } }, create: { gameId, userId }, update: {} }),
    ]),

  declinePending: (gameId: number) =>
    prisma.joinRequest.updateMany({ where: { gameId, status: { in: ["PENDING", "INVITED"] } }, data: { status: "DECLINED" } }),

  /** Requests waiting for this user: join requests to their games, and invitations to them. */
  inbox: (userId: number) =>
    prisma.joinRequest.findMany({
      where: {
        OR: [
          { status: "PENDING", game: { booking: { hostId: userId, status: "CONFIRMED" } } },
          { status: "INVITED", userId, game: { booking: { status: "CONFIRMED" } } },
        ],
      },
      include: { user: { select: { id: true, name: true } }, game: { include: detailInclude } },
      orderBy: { createdAt: "desc" },
    }),
};
