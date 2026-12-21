import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { Role } from "@prisma/client";
import { env } from "../config/env.js";
import { badRequest, conflict, unauthorized } from "../domain/errors.js";
import { userRepo } from "../repositories/user.repository.js";
import type { AuthProvider } from "../patterns/adapter/auth/auth-provider.js";
import { AuiEmailAuthAdapter } from "../patterns/adapter/auth/aui-email.adapter.js";

export interface AuthUser { id: number; role: Role; name: string; email: string }

/** The sign-in system in use. Swap for AzureAdAuthAdapter once AUI IT approves SSO. */
let provider: AuthProvider = new AuiEmailAuthAdapter();
export const setAuthProvider = (p: AuthProvider) => { provider = p; };

export function isAuiEmail(email: string) {
  return new RegExp(`^[^@\\s]+@${env.allowedEmailDomain.replace(".", "\\.")}$`, "i").test(email.trim());
}

export function signToken(u: AuthUser) {
  return jwt.sign({ sub: u.id, role: u.role, name: u.name, email: u.email }, env.jwtSecret, { expiresIn: "7d" });
}

export function verifyToken(token: string): AuthUser {
  try {
    const p = jwt.verify(token, env.jwtSecret) as unknown as { sub: number; role: Role; name: string; email: string };
    return { id: Number(p.sub), role: p.role, name: p.name, email: p.email };
  } catch {
    throw unauthorized("Your session expired, please sign in again");
  }
}

export const authService = {
  async register(input: { email: string; name: string; password: string }) {
    const email = input.email.toLowerCase().trim();
    if (!isAuiEmail(email)) throw badRequest(`Use your AUI email (@${env.allowedEmailDomain})`);
    if (input.password.length < 8) throw badRequest("The password needs at least 8 characters");
    if (await userRepo.findByEmail(email)) throw conflict("An account with this email already exists");
    const user = await userRepo.create({
      email, name: input.name.trim(), passwordHash: await bcrypt.hash(input.password, 10),
    });
    const auth = { id: user.id, role: user.role, name: user.name, email: user.email };
    return { token: signToken(auth), user: auth };
  },

  async login(credentials: Record<string, string>) {
    const identity = await provider.verify(credentials);
    if (!isAuiEmail(identity.email)) throw unauthorized("Only AUI accounts can sign in");
    const user = await userRepo.findByEmail(identity.email);
    if (!user) throw unauthorized("No PlayConnect account for this email yet");
    const auth = { id: user.id, role: user.role, name: user.name, email: user.email };
    return { token: signToken(auth), user: auth };
  },
};
