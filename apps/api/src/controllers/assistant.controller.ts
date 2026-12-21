import { Router } from "express";
import { z } from "zod";
import { assistantService } from "../services/assistant.service.js";
import { handle } from "../middleware/errors.js";
import { me } from "../middleware/auth.js";

export const assistantController = Router();

assistantController.post("/assistant/search", handle(async (req, res) => {
  const { query } = z.object({ query: z.string().min(1).max(300) }).parse(req.body);
  res.json(await assistantService.search(me(req), query));
}));

assistantController.post("/games/:id/invite-message", handle(async (req, res) => {
  res.json(await assistantService.inviteMessage(me(req), Number(req.params.id)));
}));
