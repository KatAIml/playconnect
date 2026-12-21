/**
 * Build step of the "api" service on Vercel (see vercel.json).
 * Generates the Prisma client, applies migrations on the direct (unpooled) Neon
 * connection, and loads the demo data the first time.
 */
import { execSync } from "node:child_process";

const direct = process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL;
if (!direct) {
  console.error("\nNo database configured. In Vercel: Storage -> Create Database -> Neon, connect it to this project, then redeploy.\n");
  process.exit(1);
}
const run = (cmd: string, env: NodeJS.ProcessEnv = process.env) => { console.log(`> ${cmd}`); execSync(cmd, { stdio: "inherit", env }); };
run("npx prisma generate");
run("npx prisma migrate deploy", { ...process.env, DATABASE_URL: direct });
run("npx tsx prisma/seed.ts --if-empty", { ...process.env, DATABASE_URL: direct });
