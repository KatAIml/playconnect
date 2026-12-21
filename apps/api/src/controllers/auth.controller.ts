import { Router } from "express";
import { z } from "zod";
import { authService } from "../services/auth.service.js";
import { handle } from "../middleware/errors.js";

/** CONTROLLER layer (MVC): reads the HTTP request, calls a service, returns JSON. */
export const authController = Router();

authController.post("/register", handle(async (req, res) => {
  const body = z.object({ email: z.string().email(), name: z.string().min(2).max(60), password: z.string().min(1).max(100) }).parse(req.body);
  res.status(201).json(await authService.register(body));
}));

authController.post("/login", handle(async (req, res) => {
  const body = z.object({ email: z.string(), password: z.string() }).parse(req.body);
  res.json(await authService.login(body));
}));
