import { Router } from "express";
import { z } from "zod";
import { bookingFacade } from "../patterns/facade/booking.facade.js";
import { handle } from "../middleware/errors.js";
import { me } from "../middleware/auth.js";
import { toGameSummary } from "../services/mappers.js";

export const bookingController = Router();

const BookBody = z.object({
  facilityId: z.number().int(),
  sportId: z.number().int(),
  date: z.string(),
  startHour: z.number().int().min(0).max(23),
  type: z.enum(["PRIVATE", "MIXED", "CLUB"]),
  capacity: z.number().int().min(2).max(22).optional(),
  level: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]).nullable().optional(),
  note: z.string().max(200).nullable().optional(),
  ranked: z.boolean().optional(),
  newcomersWelcome: z.boolean().optional(),
});

bookingController.post("/bookings", handle(async (req, res) => {
  const booking = await bookingFacade.book(me(req), BookBody.parse(req.body));
  res.status(201).json({ bookingId: booking.id, price: booking.price, game: booking.game ? toGameSummary({ ...booking.game, booking }) : null });
}));

bookingController.post("/bookings/:id/cancel", handle(async (req, res) => {
  res.json(await bookingFacade.cancel(me(req), Number(req.params.id)));
}));
