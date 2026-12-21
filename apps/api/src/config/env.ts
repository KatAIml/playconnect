import "dotenv/config";
import { createHash } from "node:crypto";

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export const env = {
  databaseUrl: required("DATABASE_URL"),
  // On a host without JWT_SECRET (e.g. a one-click Vercel deploy) the secret is derived from the
  // database URL, which already contains the database password and never leaves the server.
  jwtSecret: process.env.JWT_SECRET || (process.env.NODE_ENV === "production" && process.env.DATABASE_URL
    ? createHash("sha256").update(`playconnect:${process.env.DATABASE_URL}`).digest("hex")
    : "dev-only-secret"),
  port: Number(process.env.PORT ?? 4000),
  timeZone: "Africa/Casablanca",
  // Only AUI accounts may sign in (FR-01)
  allowedEmailDomain: "aui.ma",
};
