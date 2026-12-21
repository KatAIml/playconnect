/**
 * One-command demo: `npm run demo` from the repository root.
 *
 * Starts a private PostgreSQL server from node_modules (no install, no Docker),
 * applies the migrations, loads the demo data the first time, builds the web
 * client if needed, and serves everything on http://localhost:4000.
 * Press Ctrl+C to stop. `npm run demo -- --reset` reloads fresh demo data.
 */
import EmbeddedPostgres from "embedded-postgres";
import { execSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const api = path.resolve(here, "..");
const root = path.resolve(api, "../..");
const dataDir = path.join(root, ".demo-db");
const PG_PORT = Number(process.env.DEMO_PG_PORT ?? 54329);
const PORT = Number(process.env.PORT ?? 4000);
const reset = process.argv.includes("--reset");

const log = (m: string) => console.log(`\x1b[32m[playconnect]\x1b[0m ${m}`);

async function main() {
  const pg = new EmbeddedPostgres({ databaseDir: dataDir, user: "playconnect", password: "playconnect", port: PG_PORT, persistent: true });
  if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
    log("first run: creating the demo database (about 10 s)…");
    await pg.initialise();
  }
  await pg.start();
  await pg.createDatabase("playconnect").catch(() => { /* already exists */ });
  const env = { ...process.env, DATABASE_URL: `postgresql://playconnect:playconnect@localhost:${PG_PORT}/playconnect`, PORT: String(PORT) };

  const run = (cmd: string, cwd = api) => execSync(cmd, { cwd, env, stdio: "inherit" });
  log("preparing the database client…");
  run("npx prisma generate");
  log("applying migrations…");
  run("npx prisma migrate deploy");
  log(reset ? "loading fresh demo data…" : "loading demo data (skipped if already there)…");
  run(`npx tsx prisma/seed.ts ${reset ? "" : "--if-empty"}`);
  if (!fs.existsSync(path.join(root, "apps/web/dist/index.html"))) {
    log("building the web app (first run only)…");
    run("npm run build -w apps/web", root);
  }

  const server = spawn("npx tsx src/server.ts", { cwd: api, env, stdio: "inherit", shell: true });
  log(`ready: open http://localhost:${PORT}`);
  log("demo accounts (password playconnect2026): s.benali@aui.ma (student), n.amrani@aui.ma (staff)");

  const stop = async () => { server.kill(); await pg.stop().catch(() => {}); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  server.on("exit", async (code) => { await pg.stop().catch(() => {}); process.exit(code ?? 0); });
}

main().catch((e) => { console.error(e); process.exit(1); });
