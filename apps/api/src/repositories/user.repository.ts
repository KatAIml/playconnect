import type { Level, Prisma } from "@prisma/client";
import { prisma } from "../data/prisma.js";

/** Data access layer for students and staff. Only this layer talks to Prisma. */
export const userRepo = {
  findByEmail: (email: string) => prisma.user.findUnique({ where: { email } }),

  findById: (id: number) => prisma.user.findUnique({ where: { id } }),

  profile: (id: number) =>
    prisma.user.findUnique({
      where: { id },
      select: {
        id: true, email: true, name: true, role: true, bio: true, newToAui: true,
        ratings: { select: { sportId: true, rating: true, games: true, wins: true, sport: { select: { name: true } } } },
        interests: { select: { sportId: true, level: true, sport: { select: { name: true } } } },
        availability: { select: { weekday: true, startHour: true, endHour: true }, orderBy: [{ weekday: "asc" }, { startHour: "asc" }] },
      },
    }),

  create: (data: Prisma.UserCreateInput) => prisma.user.create({ data }),

  updateProfile: (
    id: number,
    data: { name?: string; bio?: string | null; newToAui?: boolean },
    interests?: { sportId: number; level: Level }[],
    availability?: { weekday: number; startHour: number; endHour: number }[],
  ) =>
    prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data });
      if (interests) {
        await tx.interest.deleteMany({ where: { userId: id } });
        await tx.interest.createMany({ data: interests.map((i) => ({ ...i, userId: id })) });
      }
      if (availability) {
        await tx.availability.deleteMany({ where: { userId: id } });
        await tx.availability.createMany({ data: availability.map((a) => ({ ...a, userId: id })) });
      }
    }),

  /** Everything the matchmaking strategy may use: sports, levels, availability. */
  matchFeatures: (ids?: number[]) =>
    prisma.user.findMany({
      where: { role: "STUDENT", ...(ids ? { id: { in: ids } } : {}) },
      select: {
        id: true, name: true, newToAui: true,
        interests: { select: { sportId: true, level: true } },
        availability: { select: { weekday: true, startHour: true, endHour: true } },
        ratings: { select: { sportId: true, rating: true } },
      },
    }),

  /** Students who played in the same games as the user (for "played together before"). */
  pastTeammates: async (userId: number) => {
    const rows = await prisma.gameMember.findMany({
      where: { game: { members: { some: { userId } } }, NOT: { userId } },
      select: { userId: true },
    });
    return new Set(rows.map((r) => r.userId));
  },

  /** Games the user played (confirmed, already dated in the past) with the other players. */
  playedGames: (userId: number, from: Date, to: Date) =>
    prisma.gameMember.findMany({
      where: { userId, game: { booking: { status: "CONFIRMED", date: { gte: from, lt: to } } } },
      select: { game: { select: { members: { select: { user: { select: { id: true, name: true } } } } } } },
    }),

  publicProfile: (id: number) =>
    prisma.user.findUnique({
      where: { id },
      select: {
        id: true, name: true, bio: true, newToAui: true,
        ratings: { select: { rating: true, games: true, sport: { select: { name: true } } } },
        interests: { select: { level: true, sport: { select: { name: true } } } },
        _count: { select: { memberships: true } },
      },
    }),
};
