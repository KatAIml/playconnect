// Neon's pooled connection (PgBouncer, transaction mode) needs Prisma's pgbouncer flag.
const url = process.env.DATABASE_URL ?? "";
if (url.includes("-pooler.") && !url.includes("pgbouncer=true")) {
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "pgbouncer=true";
}
