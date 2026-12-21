import { Router } from "express";
import { z } from "zod";
import { profileService } from "../services/profile.service.js";
import { notificationService, reportService } from "../services/notification.service.js";
import { handle } from "../middleware/errors.js";
import { me } from "../middleware/auth.js";

export const profileController = Router();

profileController.get("/me", handle(async (req, res) => res.json(await profileService.me(me(req).id))));

const Level = z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]);
profileController.put("/me", handle(async (req, res) => {
  const body = z.object({
    name: z.string().min(2).max(60).optional(),
    bio: z.string().max(200).nullable().optional(),
    newToAui: z.boolean().optional(),
    interests: z.array(z.object({ sportId: z.number().int(), level: Level })).max(10).optional(),
    availability: z.array(z.object({
      weekday: z.number().int().min(0).max(6), startHour: z.number().int().min(0).max(23), endHour: z.number().int().min(1).max(24),
    }).refine((a) => a.startHour < a.endHour, "start must be before end")).max(30).optional(),
  }).parse(req.body);
  await profileService.update(me(req).id, body);
  res.json(await profileService.me(me(req).id));
}));

profileController.get("/me/stats", handle(async (req, res) => res.json(await profileService.stats(me(req).id))));

profileController.get("/me/bookings", handle(async (req, res) => res.json(await profileService.bookings(me(req).id))));

profileController.get("/players/:id", handle(async (req, res) => res.json(await profileService.publicProfile(Number(req.params.id)))));

profileController.post("/players/:id/report", handle(async (req, res) => {
  const { reason } = z.object({ reason: z.string().min(3).max(300) }).parse(req.body);
  await reportService.report(me(req).id, Number(req.params.id), reason);
  res.status(201).json({ reported: true });
}));

profileController.get("/notifications", handle(async (req, res) => res.json(await notificationService.list(me(req).id))));
profileController.post("/notifications/read", handle(async (req, res) => {
  await notificationService.markAllRead(me(req).id);
  res.json({ ok: true });
}));
