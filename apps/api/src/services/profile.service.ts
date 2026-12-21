import type { Level } from "@prisma/client";
import { userRepo } from "../repositories/user.repository.js";
import { bookingRepo } from "../repositories/booking.repository.js";
import { ruleRepo } from "../repositories/rule.repository.js";
import { notFound } from "../domain/errors.js";
import { addDays, fromDbDate, toDbDate, today, weekStart } from "../domain/time.js";
import { bookingsLeft } from "../domain/rules.js";
import { toGameSummary } from "./mappers.js";

export const profileService = {
  async me(userId: number) {
    const profile = await userRepo.profile(userId);
    if (!profile) throw notFound("User not found");
    const rules = await ruleRepo.get();
    const start = weekStart(today());
    const used = await bookingRepo.countHostedBetween(userId, start, addDays(start, 6));
    return { ...profile, quota: { weeklyCap: rules.weeklyCap, left: bookingsLeft(used, rules.weeklyCap) } };
  },

  update(userId: number, input: {
    name?: string; bio?: string | null; newToAui?: boolean;
    interests?: { sportId: number; level: Level }[];
    availability?: { weekday: number; startHour: number; endHour: number }[];
  }) {
    return userRepo.updateProfile(userId, { name: input.name, bio: input.bio, newToAui: input.newToAui }, input.interests, input.availability);
  },

  async bookings(userId: number) {
    const rows = await bookingRepo.forPlayer(userId);
    return rows.map((b) => ({
      bookingId: b.id,
      status: b.status,
      price: b.price,
      refund: b.refund,
      isHost: b.hostId === userId,
      date: fromDbDate(b.date),
      startHour: b.startHour,
      facility: b.facility,
      sport: b.sport,
      game: b.game ? toGameSummary({ ...b.game, booking: b }) : null,
    }));
  },

  /** Home screen stats: games this term, hours played, favourite teammate, best rating. */
  async stats(userId: number) {
    const played = await userRepo.playedGames(userId, toDbDate(addDays(today(), -120)), toDbDate(today()));
    const counts = new Map<number, { name: string; n: number }>();
    for (const g of played) for (const m of g.game.members) {
      if (m.user.id === userId) continue;
      const e = counts.get(m.user.id) ?? { name: m.user.name, n: 0 };
      e.n++; counts.set(m.user.id, e);
    }
    const favourite = [...counts.values()].sort((a, b) => b.n - a.n)[0] ?? null;
    const profile = await userRepo.profile(userId);
    const best = profile?.ratings.filter((r) => r.games > 0).sort((a, b) => b.rating - a.rating)[0];
    return {
      gamesThisTerm: played.length,
      hoursThisTerm: played.length, // every slot is one hour
      peopleMet: counts.size,
      favourite: favourite && { name: favourite.name, games: favourite.n },
      bestRating: best ? { sport: best.sport.name, rating: best.rating } : null,
    };
  },

  publicProfile: async (id: number) => {
    const p = await userRepo.publicProfile(id);
    if (!p) throw notFound("Player not found");
    return {
      id: p.id, name: p.name, bio: p.bio, newToAui: p.newToAui, gamesPlayed: p._count.memberships,
      sports: p.interests.map((i) => ({ sport: i.sport.name, level: i.level })),
      ratings: p.ratings.filter((r) => r.games > 0).map((r) => ({ sport: r.sport.name, rating: r.rating, games: r.games })),
    };
  },
};
