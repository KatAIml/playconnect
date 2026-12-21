import "dotenv/config";

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export const env = {
  databaseUrl: required("DATABASE_URL"),
  jwtSecret: required("JWT_SECRET", process.env.NODE_ENV === "production" ? undefined : "dev-only-secret"),
  port: Number(process.env.PORT ?? 4000),
  timeZone: "Africa/Casablanca",
  // Only AUI accounts may sign in (FR-01)
  allowedEmailDomain: "aui.ma",
};
