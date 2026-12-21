import type { Outcome, Team } from "@prisma/client";
import { prisma } from "../data/prisma.js";
import { toDbDate } from "../domain/time.js";

export const ratingRepo = {
  forUser: (userId: number) =>
    prisma.rating.findMany({ where: { userId }, include: { sport: { select: { name: true } } } }),

  forUsers: (userIds: number[], sportId: number) =>
    prisma.rating.findMany({ where: { userId: { in: userIds }, sportId } }),

  /** Sets the teams, stores the result and applies the rating changes in ONE transaction. */
  recordResult: (r: {
    gameId: number; sportId: number; outcome: Outcome; scoreA: number | null; scoreB: number | null;
    teams: { userId: number; team: Team }[];
    changes: { userId: number; newRating: number; won: boolean }[];
  }) =>
    prisma.$transaction(async (tx) => {
      for (const t of r.teams) {
        await tx.gameMember.update({ where: { gameId_userId: { gameId: r.gameId, userId: t.userId } }, data: { team: t.team } });
      }
      await tx.gameResult.create({ data: { gameId: r.gameId, outcome: r.outcome, scoreA: r.scoreA, scoreB: r.scoreB } });
      for (const c of r.changes) {
        await tx.rating.upsert({
          where: { userId_sportId: { userId: c.userId, sportId: r.sportId } },
          create: { userId: c.userId, sportId: r.sportId, rating: c.newRating, games: 1, wins: c.won ? 1 : 0 },
          update: { rating: c.newRating, games: { increment: 1 }, wins: { increment: c.won ? 1 : 0 } },
        });
      }
    }),

  top: (sportId: number, take = 20) =>
    prisma.rating.findMany({
      where: { sportId, games: { gt: 0 } },
      orderBy: [{ rating: "desc" }, { games: "desc" }],
      take,
      include: { user: { select: { id: true, name: true, newToAui: true } } },
    }),

  rankOf: async (userId: number, sportId: number) => {
    const mine = await prisma.rating.findUnique({ where: { userId_sportId: { userId, sportId } } });
    if (!mine || mine.games === 0) return null;
    const above = await prisma.rating.count({ where: { sportId, games: { gt: 0 }, rating: { gt: mine.rating } } });
    return { rank: above + 1, rating: mine.rating, games: mine.games, wins: mine.wins };
  },

  /** Games each student played (confirmed, already started) between two dates, with their teammates. */
  playedBetween: (from: string, to: string, sportId?: number) =>
    prisma.gameMember.findMany({
      where: {
        game: { booking: { status: "CONFIRMED", date: { gte: toDbDate(from), lte: toDbDate(to) }, ...(sportId ? { sportId } : {}) } },
      },
      select: { userId: true, gameId: true, user: { select: { name: true, newToAui: true } }, game: { select: { members: { select: { userId: true } } } } },
    }),
};
