import { Router } from "express";
import { z } from "zod";
import { gameService } from "../services/game.service.js";
import { gameRepo } from "../repositories/game.repository.js";
import { toGameSummary } from "../services/mappers.js";
import { handle } from "../middleware/errors.js";
import { me } from "../middleware/auth.js";
import { leaderboardService } from "../services/leaderboard.service.js";

export const gameController = Router();

const num = (v: unknown) => (v === undefined || v === "" ? undefined : Number(v));

gameController.get("/games/board", handle(async (req, res) => {
  const q = req.query;
  res.json(await gameService.board(me(req), {
    sportId: num(q.sportId), date: q.date ? String(q.date) : undefined,
    level: q.level ? (String(q.level) as "BEGINNER") : undefined,
    afterHour: num(q.afterHour), beforeHour: num(q.beforeHour),
    view: ["soon", "social", "ranked"].includes(String(q.view)) ? (String(q.view) as "soon") : "foryou",
  }));
}));

gameController.get("/games/:id", handle(async (req, res) => res.json(await gameService.detail(me(req), Number(req.params.id)))));

gameController.post("/games/:id/requests", handle(async (req, res) => {
  const { message } = z.object({ message: z.string().max(200).nullable().optional() }).parse(req.body ?? {});
  res.status(201).json(await gameService.requestJoin(me(req), Number(req.params.id), message));
}));

gameController.get("/games/:id/suggestions", handle(async (req, res) => res.json(await gameService.suggestions(me(req), Number(req.params.id)))));

gameController.post("/games/:id/invite", handle(async (req, res) => {
  const { userId } = z.object({ userId: z.number().int() }).parse(req.body);
  res.status(201).json(await gameService.invite(me(req), Number(req.params.id), userId));
}));

gameController.post("/games/:id/invite-top", handle(async (req, res) => res.status(201).json(await gameService.inviteTop(me(req), Number(req.params.id)))));

gameController.post("/games/:id/result", handle(async (req, res) => {
  const body = z.object({
    teamA: z.array(z.number().int()).min(1), teamB: z.array(z.number().int()).min(1),
    outcome: z.enum(["TEAM_A", "TEAM_B", "DRAW"]),
    scoreA: z.number().int().min(0).max(99).nullable().optional(), scoreB: z.number().int().min(0).max(99).nullable().optional(),
  }).parse(req.body);
  res.status(201).json(await gameService.recordResult(me(req), Number(req.params.id), body));
}));

gameController.get("/leaderboard", handle(async (req, res) => {
  res.json(await leaderboardService.forSport(me(req).id, Number(req.query.sportId)));
}));

gameController.post("/games/:id/leave", handle(async (req, res) => res.json(await gameService.leave(me(req), Number(req.params.id)))));

gameController.post("/requests/:id/answer", handle(async (req, res) => {
  const { accept } = z.object({ accept: z.boolean() }).parse(req.body);
  res.json(await gameService.answerRequest(me(req), Number(req.params.id), accept));
}));

gameController.post("/invitations/:id/respond", handle(async (req, res) => {
  const { accept } = z.object({ accept: z.boolean() }).parse(req.body);
  res.json(await gameService.respondInvite(me(req), Number(req.params.id), accept));
}));

/** Requests waiting for me: to my games, and invitations to me. */
gameController.get("/inbox", handle(async (req, res) => {
  const userId = me(req).id;
  const rows = await gameRepo.inbox(userId);
  res.json(rows.map((r) => ({
    id: r.id, status: r.status, message: r.message, user: r.user,
    kind: r.status === "INVITED" ? "invitation" : "request",
    game: toGameSummary(r.game),
  })));
}));
