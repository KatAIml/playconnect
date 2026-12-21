import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "../domain/errors.js";

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) return res.status(err.status).json({ error: err.message, code: err.code });
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return res.status(400).json({ error: `${first.path.join(".") || "input"}: ${first.message}`, code: "VALIDATION" });
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong on our side", code: "SERVER" });
}

/** Wraps async handlers so thrown errors reach errorHandler (Express 4). */
export const handle =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);
