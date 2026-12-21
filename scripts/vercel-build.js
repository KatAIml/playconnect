// Build for Vercel: client, migrations (on the direct, unpooled connection), demo data once, API.
import { execSync } from "node:child_process";

const run = (cmd, env = process.env) => { console.log(`\n> ${cmd}`); execSync(cmd, { stdio: "inherit", env }); };
const direct = process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL;
if (!direct) {
  console.error("\nNo database configured. In Vercel: Storage -> Create Database -> Neon, connect it to this project, then redeploy.\n");
  process.exit(1);
}
const dbEnv = { ...process.env, DATABASE_URL: direct };

run("npx prisma generate --schema apps/api/prisma/schema.prisma");
run("npx prisma migrate deploy --schema apps/api/prisma/schema.prisma", dbEnv);
run("npx tsx apps/api/prisma/seed.ts --if-empty", dbEnv);
run("npm run build -w apps/web");
run("npx tsc -p apps/api/tsconfig.build.json");
