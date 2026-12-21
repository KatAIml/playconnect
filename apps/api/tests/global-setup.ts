import { execSync } from "node:child_process";

/** Applies the migrations to the test database once before the integration tests. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://playconnect@localhost:5433/playconnect_test";
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url }, stdio: "ignore" });
}
