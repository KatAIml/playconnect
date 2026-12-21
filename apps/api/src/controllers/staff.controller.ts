import { Router } from "express";
import { z } from "zod";
import { staffService } from "../services/staff.service.js";
import { bookingFacade } from "../patterns/facade/booking.facade.js";
import { handle } from "../middleware/errors.js";
import { me, requireStaff } from "../middleware/auth.js";

export const staffController = Router();
staffController.use(requireStaff);

staffController.get("/overview", handle(async (_req, res) => res.json(await staffService.overview())));
staffController.get("/blocks", handle(async (_req, res) => res.json(await staffService.blocks())));

staffController.post("/blocks", handle(async (req, res) => {
  const body = z.object({
    facilityId: z.number().int(), date: z.string(), startHour: z.number().int().min(0).max(23), reason: z.string().max(120),
  }).parse(req.body);
  res.status(201).json(await staffService.block(me(req), body));
}));

staffController.delete("/blocks/:id", handle(async (req, res) => res.json(await staffService.unblock(Number(req.params.id)))));

staffController.post("/bookings/:id/cancel", handle(async (req, res) => {
  const { reason } = z.object({ reason: z.string().max(120).optional() }).parse(req.body ?? {});
  res.json(await bookingFacade.cancel(me(req), Number(req.params.id), { byStaff: true, reason }));
}));

staffController.get("/rules", handle(async (_req, res) => res.json(await staffService.rules())));
staffController.put("/rules", handle(async (req, res) => {
  const body = z.object({
    weeklyCap: z.number().int().min(1).max(14).optional(),
    maxDaysAhead: z.number().int().min(1).max(30).optional(),
    fullRefundHours: z.number().int().min(0).max(72).optional(),
  }).parse(req.body);
  res.json(await staffService.updateRules(body));
}));

staffController.get("/reports", handle(async (_req, res) => res.json(await staffService.reports())));
