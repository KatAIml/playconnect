import { Router } from "express";
import { facilityRepo } from "../repositories/facility.repository.js";
import { availabilityService } from "../services/availability.service.js";
import { handle } from "../middleware/errors.js";
import { me } from "../middleware/auth.js";
import { today } from "../domain/time.js";
import { ruleRepo } from "../repositories/rule.repository.js";

export const facilityController = Router();

facilityController.get("/sports", handle(async (_req, res) => res.json(await facilityRepo.sports())));

facilityController.get("/facilities", handle(async (_req, res) => {
  const [list, rules] = await Promise.all([facilityRepo.list(), ruleRepo.get()]);
  res.json({
    today: today(),
    maxDaysAhead: rules.maxDaysAhead,
    facilities: list.map((f) => ({
      id: f.id, name: f.name, kind: f.kind, openHour: f.openHour, closeHour: f.closeHour,
      pricePerHour: f.pricePerHour, lightsFee: f.lightsFee, lightsFrom: f.lightsFrom,
      sports: f.sports.map((s) => ({ id: s.sport.id, name: s.sport.name, playersPerGame: s.sport.playersPerGame })),
    })),
  });
}));

facilityController.get("/facilities/:id/slots", handle(async (req, res) => {
  const date = String(req.query.date ?? today());
  res.json({ date, slots: await availabilityService.slots(Number(req.params.id), date, me(req).id) });
}));
