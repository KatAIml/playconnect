import { ratingRepo } from "../repositories/rating.repository.js";
import { facilityRepo } from "../repositories/facility.repository.js";
import { addDays, today } from "../domain/time.js";
import { notFound } from "../domain/errors.js";

/** Leaderboards: ranked ratings, most active players, and most social players (distinct teammates). */
export const leaderboardService = {
  async forSport(userId: number, sportId: number) {
    const sport = (await facilityRepo.sports()).find((s) => s.id === sportId);
    if (!sport) throw notFound("Sport not found");

    const top = await ratingRepo.top(sportId);
    const played = await ratingRepo.playedBetween(addDays(today(), -30), today(), sportId);

    const byUser = new Map<number, { name: string; newToAui: boolean; games: Set<number>; mates: Set<number> }>();
    for (const m of played) {
      const e = byUser.get(m.userId) ?? { name: m.user.name, newToAui: m.user.newToAui, games: new Set(), mates: new Set() };
      e.games.add(m.gameId);
      m.game.members.forEach((x) => { if (x.userId !== m.userId) e.mates.add(x.userId); });
      byUser.set(m.userId, e);
    }
    const rows = [...byUser.entries()].map(([id, e]) => ({ id, name: e.name, newToAui: e.newToAui, games: e.games.size, teammates: e.mates.size }));

    return {
      sport,
      ranked: top.map((r, i) => ({ rank: i + 1, id: r.user.id, name: r.user.name, rating: r.rating, games: r.games, wins: r.wins, newToAui: r.user.newToAui })),
      me: await ratingRepo.rankOf(userId, sportId),
      mostActive: [...rows].sort((a, b) => b.games - a.games || a.name.localeCompare(b.name)).slice(0, 10),
      mostSocial: [...rows].sort((a, b) => b.teammates - a.teammates || a.name.localeCompare(b.name)).slice(0, 10),
    };
  },
};
