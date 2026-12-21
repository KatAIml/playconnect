import type { NextFunction, Request, Response } from "express";
import { verifyToken, type AuthUser } from "../services/auth.service.js";
import { forbidden, unauthorized } from "../domain/errors.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { user?: AuthUser } }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return next(unauthorized());
  try { req.user = verifyToken(token); next(); } catch (e) { next(e); }
}

export function requireStaff(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.role !== "STAFF") return next(forbidden("Sports Center staff only"));
  next();
}

/** The signed-in user (set by requireAuth). */
export const me = (req: Request) => req.user!;
