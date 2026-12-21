import type { Level } from "@prisma/client";
import { gameRepo, type GameDetail } from "../repositories/game.repository.js";
import { userRepo } from "../repositories/user.repository.js";
import { creatorFor } from "../patterns/factory/game-creators.js";
import { defaultScoring, type PlayerFeatures, type ScoringStrategy, type GameFeatures } from "../patterns/strategy/scoring.js";
import { eventBus } from "../patterns/observer/event-bus.js";
import { badRequest, conflict, forbidden, notFound } from "../domain/errors.js";
import { addDays, currentHour, fromDbDate, hoursUntil, today, weekday } from "../domain/time.js";
import { average, START_RATING, teamDelta, type Outcome } from "../domain/elo.js";
import { ratingRepo } from "../repositories/rating.repository.js";
import { toGameSummary } from "./mappers.js";
import type { AuthUser } from "./auth.service.js";

export interface BoardFilters {
  sport?: string | null; // name
  sportId?: number | null;
  level?: Level | null;
  date?: string | null;
  afterHour?: number | null;
  beforeHour?: number | null;
  /** foryou: ranked by match score · soon: short of players, starting within 24 h · social: newcomers welcome · ranked */
  view?: "foryou" | "soon" | "social" | "ranked";
}

let scoring: ScoringStrategy = defaultScoring;
/** Lets tests or a future ML model replace the scoring strategy. */
export const setScoringStrategy = (s: ScoringStrategy) => { scoring = s; };

const isPast = (g: GameDetail) => {
  const d = fromDbDate(g.booking.date);
  const now = today();
  return d < now || (d === now && g.booking.startHour <= currentHour());
};

const ratingOf = (u: { ratings: { sportId: number; rating: number }[] }, sportId: number) =>
  u.ratings.find((r) => r.sportId === sportId)?.rating ?? START_RATING;

const gameFeatures = (g: GameDetail): GameFeatures => ({
  ranked: g.ranked,
  newcomersWelcome: g.newcomersWelcome,
  avgRating: g.ranked ? average(g.members.map((m) => ratingOf(m.user, g.booking.sportId))) : undefined,
  sportId: g.booking.sportId,
  sportName: g.booking.sport.name,
  weekday: weekday(fromDbDate(g.booking.date)),
  startHour: g.booking.startHour,
  level: g.level,
  memberIds: g.members.map((m) => m.userId),
  capacity: g.capacity,
});

async function playerFeatures(userId: number): Promise<PlayerFeatures> {
  const [u] = await userRepo.matchFeatures([userId]);
  return {
    userId,
    levels: new Map((u?.interests ?? []).map((i) => [i.sportId, i.level])),
    availability: u?.availability ?? [],
    pastTeammates: await userRepo.pastTeammates(userId),
    newToAui: u?.newToAui ?? false,
    ratings: new Map((u?.ratings ?? []).map((r) => [r.sportId, r.rating])),
  };
}

async function loadGame(id: number) {
  const g = await gameRepo.detail(id);
  if (!g || g.booking.status !== "CONFIRMED") throw notFound("This game does not exist or was cancelled");
  return g;
}

export const gameService = {
  /** FR-12 to FR-15: the match board, ranked for this student, with reasons. */
  async board(user: AuthUser, f: BoardFilters = {}) {
    const games = await gameRepo.openMixedFrom(today(), addDays(today(), 14));
    const me = await playerFeatures(user.id);
    return games
      .filter((g) => !isPast(g) && g.members.length < g.capacity && !g.members.some((m) => m.userId === user.id))
      .filter((g) => !f.sportId || g.booking.sportId === f.sportId)
      .filter((g) => !f.sport || g.booking.sport.name.toLowerCase() === f.sport.toLowerCase())
      .filter((g) => !f.level || !g.level || g.level === f.level)
      .filter((g) => !f.date || fromDbDate(g.booking.date) === f.date)
      .filter((g) => f.afterHour == null || g.booking.startHour >= f.afterHour)
      .filter((g) => f.beforeHour == null || g.booking.startHour <= f.beforeHour)
      .filter((g) => f.view !== "social" || g.newcomersWelcome)
      .filter((g) => f.view !== "ranked" || g.ranked)
      .filter((g) => f.view !== "soon" || hoursUntil(fromDbDate(g.booking.date), g.booking.startHour) <= 24)
      .map((g) => {
        const match = scoring.score(me, gameFeatures(g));
        const myRequest = g.requests.find((r) => r.userId === user.id);
        const startsInHours = Math.round(hoursUntil(fromDbDate(g.booking.date), g.booking.startHour));
        return { ...toGameSummary(g), match, startsInHours, myRequest: myRequest?.status ?? null };
      })
      .sort((a, b) =>
        f.view === "soon"
          ? a.startsInHours - b.startsInHours || (b.capacity - b.filled) - (a.capacity - a.filled)
          : b.match.score - a.match.score || a.date.localeCompare(b.date) || a.startHour - b.startHour);
  },

  async detail(user: AuthUser, id: number) {
    const g = await gameRepo.detail(id);
    if (!g) throw notFound("Game not found");
    const isHost = g.booking.hostId === user.id;
    const isMember = g.members.some((m) => m.userId === user.id);
    const myRequest = g.requests.find((r) => r.userId === user.id) ?? null;
    const policy = creatorFor(g.type).policy();
    if (!policy.listedOnBoard && !isHost && !isMember && !myRequest && user.role !== "STAFF") {
      throw forbidden("This is a private game");
    }
    const levelIn = (interests: { sportId: number; level: Level }[]) =>
      interests.find((i) => i.sportId === g.booking.sportId)?.level ?? null;
    return {
      ...toGameSummary(g),
      past: isPast(g),
      isHost, isMember,
      acceptsRequests: policy.acceptsJoinRequests,
      myRequest: myRequest && { id: myRequest.id, status: myRequest.status },
      canRecordResult: isHost && g.ranked && isPast(g) && !g.result && g.members.length >= 2,
      result: g.result && { outcome: g.result.outcome, scoreA: g.result.scoreA, scoreB: g.result.scoreB },
      members: g.members.map((m) => ({
        id: m.userId, name: m.user.name, level: levelIn(m.user.interests), newToAui: m.user.newToAui,
        team: m.team, rating: g.ranked ? ratingOf(m.user, g.booking.sportId) : null,
      })),
      requests: isHost
        ? g.requests.filter((r) => r.status === "PENDING" || r.status === "INVITED").map((r) => ({
            id: r.id, status: r.status, message: r.message, user: { id: r.user.id, name: r.user.name, level: levelIn(r.user.interests) },
          }))
        : [],
    };
  },

  /** FR-18: ask to join a Mixed game. */
  async requestJoin(user: AuthUser, gameId: number, message?: string | null) {
    const g = await loadGame(gameId);
    if (isPast(g)) throw badRequest("This game has already started");
    if (g.members.some((m) => m.userId === user.id)) throw conflict("You are already in this game");
    if (g.members.length >= g.capacity) throw conflict("This game is full");
    const existing = g.requests.find((r) => r.userId === user.id);
    if (existing?.status === "INVITED") return this.respondInvite(user, existing.id, true);
    if (existing?.status === "PENDING") throw conflict("You already asked to join this game");
    if (!creatorFor(g.type).policy().acceptsJoinRequests) throw forbidden("This game is invitation only");

    const req = await gameRepo.upsertRequest(gameId, user.id, "PENDING", message?.trim().slice(0, 200) || null);
    await eventBus.publish({ type: "request.created", gameId, requestId: req.id, hostId: g.booking.hostId, fromName: user.name });
    return { id: req.id, status: req.status };
  },

  /** FR-19: the host accepts or declines a join request. */
  async answerRequest(user: AuthUser, requestId: number, accept: boolean) {
    const req = await gameRepo.findRequest(requestId);
    if (!req) throw notFound("Request not found");
    if (req.game.booking.hostId !== user.id) throw forbidden("Only the host can answer join requests");
    if (req.status !== "PENDING") throw conflict("This request was already answered");
    return finishAnswer(req.game, requestId, req.userId, accept, true, user);
  },

  /** FR-21: the invited student accepts or declines. */
  async respondInvite(user: AuthUser, requestId: number, accept: boolean) {
    const req = await gameRepo.findRequest(requestId);
    if (!req || req.userId !== user.id) throw notFound("Invitation not found");
    if (req.status !== "INVITED") throw conflict("This invitation was already answered");
    return finishAnswer(req.game, requestId, user.id, accept, false, user);
  },

  /** FR-16: up to 10 suggested players for the host, with reasons. */
  async suggestions(user: AuthUser, gameId: number) {
    const g = await loadGame(gameId);
    if (g.booking.hostId !== user.id) throw forbidden("Only the host sees suggestions");
    const exclude = new Set([...g.members.map((m) => m.userId), ...g.requests.map((r) => r.userId)]);
    const features = gameFeatures(g);
    const candidates = (await userRepo.matchFeatures()).filter((u) => !exclude.has(u.id));
    const hostTeammates = await userRepo.pastTeammates(user.id);
    return candidates
      .map((u) => {
        const player: PlayerFeatures = {
          userId: u.id,
          levels: new Map(u.interests.map((i) => [i.sportId, i.level])),
          availability: u.availability,
          // approximation for speed: people the host has played with count as "played with them before"
          pastTeammates: hostTeammates.has(u.id) ? new Set([user.id]) : new Set(),
        };
        const level = player.levels.get(features.sportId) ?? null;
        return { id: u.id, name: u.name, level, match: scoring.score(player, features) };
      })
      .filter((s) => s.level !== null)
      .sort((a, b) => b.match.score - a.match.score || a.name.localeCompare(b.name))
      .slice(0, 10);
  },

  async invite(user: AuthUser, gameId: number, inviteeId: number) {
    const g = await loadGame(gameId);
    if (g.booking.hostId !== user.id) throw forbidden("Only the host can invite players");
    if (g.members.length >= g.capacity) throw conflict("This game is already full");
    if (g.members.some((m) => m.userId === inviteeId)) throw conflict("This player is already in the game");
    const invitee = await userRepo.findById(inviteeId);
    if (!invitee || invitee.role !== "STUDENT") throw notFound("Player not found");
    const existing = g.requests.find((r) => r.userId === inviteeId);
    if (existing?.status === "PENDING") return finishAnswer(g, existing.id, inviteeId, true, true, user);
    const req = await gameRepo.upsertRequest(gameId, inviteeId, "INVITED", null);
    await eventBus.publish({ type: "request.invited", gameId, userId: inviteeId, hostName: user.name, sportName: g.booking.sport.name });
    return { id: req.id, status: req.status };
  },

  /** Fill the team: invite the best suggested players, as many as there are free spots. */
  async inviteTop(user: AuthUser, gameId: number) {
    const g = await loadGame(gameId);
    const spots = g.capacity - g.members.length - g.requests.filter((r) => r.status === "INVITED").length;
    if (spots <= 0) throw conflict("No free spots left to fill");
    const best = (await this.suggestions(user, gameId)).slice(0, spots);
    for (const p of best) await this.invite(user, gameId, p.id);
    return { invited: best.map((p) => ({ id: p.id, name: p.name })) };
  },

  /** Ranked lobby: the host records the teams and the result; ratings change (Elo). */
  async recordResult(user: AuthUser, gameId: number, input: { teamA: number[]; teamB: number[]; outcome: Outcome; scoreA?: number | null; scoreB?: number | null }) {
    const g = await loadGame(gameId);
    if (g.booking.hostId !== user.id) throw forbidden("Only the host records the result");
    if (!g.ranked) throw badRequest("This game is not ranked");
    if (!isPast(g)) throw badRequest("You can record the result once the game has started");
    if (g.result) throw conflict("The result was already recorded");
    const members = new Set(g.members.map((m) => m.userId));
    const all = [...input.teamA, ...input.teamB];
    if (input.teamA.length === 0 || input.teamB.length === 0) throw badRequest("Each team needs at least one player");
    if (new Set(all).size !== all.length || all.length !== members.size || !all.every((id) => members.has(id))) {
      throw badRequest("Put every player in exactly one team");
    }

    const sportId = g.booking.sportId;
    const current = new Map(g.members.map((m) => [m.userId, ratingOf(m.user, sportId)]));
    const deltaA = teamDelta(average(input.teamA.map((id) => current.get(id)!)), average(input.teamB.map((id) => current.get(id)!)), input.outcome);
    const changes = all.map((id) => {
      const inA = input.teamA.includes(id);
      const before = current.get(id)!;
      return { userId: id, before, after: before + (inA ? deltaA : -deltaA), won: input.outcome === (inA ? "TEAM_A" : "TEAM_B") };
    });
    await ratingRepo.recordResult({
      gameId, sportId, outcome: input.outcome, scoreA: input.scoreA ?? null, scoreB: input.scoreB ?? null,
      teams: all.map((id) => ({ userId: id, team: input.teamA.includes(id) ? "A" : "B" })),
      changes: changes.map((c) => ({ userId: c.userId, newRating: c.after, won: c.won })),
    });
    await eventBus.publish({ type: "game.result", gameId, sportName: g.booking.sport.name, changes });
    return { outcome: input.outcome, changes };
  },

  async leave(user: AuthUser, gameId: number) {
    const g = await loadGame(gameId);
    if (g.booking.hostId === user.id) throw badRequest("The host cancels the booking instead of leaving");
    if (!g.members.some((m) => m.userId === user.id)) throw conflict("You are not in this game");
    await gameRepo.removeMember(gameId, user.id);
    const req = g.requests.find((r) => r.userId === user.id);
    if (req) await gameRepo.setRequestStatus(req.id, "DECLINED");
    await eventBus.publish({ type: "request.answered", gameId, userId: user.id, accepted: false, byHost: false, hostId: g.booking.hostId, name: user.name });
    return { left: true };
  },
};

async function finishAnswer(g: GameDetail, requestId: number, playerId: number, accept: boolean, byHost: boolean, actor: AuthUser) {
  if (accept) {
    if (g.members.length >= g.capacity) throw conflict("This game is already full");
    if (isPast(g)) throw badRequest("This game has already started");
    await gameRepo.acceptRequest(requestId, g.id, playerId);
  } else {
    await gameRepo.setRequestStatus(requestId, "DECLINED");
  }
  await eventBus.publish({
    type: "request.answered", gameId: g.id, userId: playerId, accepted: accept, byHost,
    hostId: g.booking.hostId, name: actor.name,
  });
  const filled = g.members.length + (accept ? 1 : 0);
  if (accept && filled >= g.capacity) {
    await gameRepo.declinePending(g.id);
    await eventBus.publish({ type: "game.full", gameId: g.id, memberIds: [...g.members.map((m) => m.userId), playerId] });
  }
  return { id: requestId, status: accept ? "ACCEPTED" : "DECLINED", filled, capacity: g.capacity };
}
