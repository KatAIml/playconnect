import express, { type RequestHandler } from "express";
import cors from "cors";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler } from "./middleware/errors.js";
import { authController } from "./controllers/auth.controller.js";
import { facilityController } from "./controllers/facility.controller.js";
import { bookingController } from "./controllers/booking.controller.js";
import { gameController } from "./controllers/game.controller.js";
import { profileController } from "./controllers/profile.controller.js";
import { assistantController } from "./controllers/assistant.controller.js";
import { staffController } from "./controllers/staff.controller.js";

/**
 * Application tier entry point. Layers, top to bottom:
 *   controllers (HTTP) -> services + facade (business rules) -> repositories (data access) -> PostgreSQL
 * Each layer only calls the layer below it.
 */
export interface AppOptions {
  /** true when a Socket.IO server runs next to the API (not on serverless hosts such as Vercel) */
  realtime?: boolean;
  /** serve the built React client from this process (false on Vercel, which serves it from its CDN) */
  serveWeb?: boolean;
  /** extra middleware that runs before the routes */
  before?: RequestHandler[];
}

export function createApp({ realtime = false, serveWeb = true, before = [] }: AppOptions = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "100kb" }));
  for (const mw of before) app.use(mw);

  // the client asks this to know whether to open a WebSocket or poll for updates
  app.get("/api/health", (_req, res) => res.json({ ok: true, realtime }));
  app.use("/api/auth", authController);

  const api = express.Router();
  api.use(requireAuth);
  api.use(facilityController, bookingController, gameController, profileController, assistantController);
  api.use("/staff", staffController);
  app.use("/api", api);
  app.use("/api", (_req, res) => res.status(404).json({ error: "Unknown API route" }));

  // In production the same server also serves the built React client (apps/web/dist).
  const here = path.dirname(fileURLToPath(import.meta.url));
  const webDist = path.resolve(here, "../../web/dist");
  if (serveWeb && fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get("*", (_req, res) => res.sendFile(path.join(webDist, "index.html")));
  }

  app.use(errorHandler);
  return app;
}
