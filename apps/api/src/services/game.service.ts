import type { Level } from "@prisma/client";
import { gameRepo, type GameDetail } from "../repositories/game.repository.js";
import { userRepo } from "../repositories/user.repository.js";
import { creatorFor } from "../patterns/factory/game-creators.js";
import { defaultScoring, type PlayerFeatures, type ScoringStrategy, type GameFeatures } from "../patterns/strategy/scoring.js";
import { eventBus } from "../patterns/observer/event-bus.js";
import { badRequest, conflict, forbidden, notFound } from "../domain/errors.js";
import { addDays, currentHour, fromDbDate, today, weekday } from "../domain/time.js";
import { toGameSummary } from "./mappers.js";
import type { AuthUser } from "./auth.service.js";

export interface BoardFilters {
  sport?: string | null; // name
  sportId?: number | null;
  level?: Level | null;
  date?: string | null;
  afterHour?: number | null;
  beforeHour?: number | null;
}

let scoring: ScoringStrategy = defaultScoring;
/** Lets tests or a future ML model replace the scoring strategy. */
export const setScoringStrategy = (s: ScoringStrategy) => { scoring = s; };

const isPast = (g: GameDetail) => {
  const d = fromDbDate(g.booking.date);
  const now = today();
  return d < now || (d === now && g.booking.startHour <= currentHour());
};

const gameFeatures = (g: GameDetail): GameFeatures => ({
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
      .map((g) => {
        const match = scoring.score(me, gameFeatures(g));
        const myRequest = g.requests.find((r) => r.userId === user.id);
        return { ...toGameSummary(g), match, myRequest: myRequest?.status ?? null };
      })
      .sort((a, b) => b.match.score - a.match.score || a.date.localeCompare(b.date) || a.startHour - b.startHour);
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
      members: g.members.map((m) => ({ id: m.userId, name: m.user.name, level: levelIn(m.user.interests) })),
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
