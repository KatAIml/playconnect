/**
 * Serverless entry (Vercel). The same layered app, with two differences:
 *  - no Socket.IO server (serverless functions cannot keep WebSockets open):
 *    the client sees realtime=false in /api/health and polls instead;
 *  - no setInterval job: the reminder check runs lazily, at most once a minute,
 *    when requests come in.
 */
import type { NextFunction, Request, Response } from "express";
import { createApp } from "./app.js";
import { eventBus } from "./patterns/observer/event-bus.js";
import { NotificationObserver } from "./patterns/observer/notification.observer.js";
import { reminderTick } from "./jobs/reminders.js";

eventBus.subscribe(new NotificationObserver());

let lastTick = 0;
function lazyReminders(_req: Request, _res: Response, next: NextFunction) {
  const now = Date.now();
  if (now - lastTick > 60_000) {
    lastTick = now;
    reminderTick().catch((e) => console.error("reminder check failed", e));
  }
  next();
}

export default createApp({ realtime: false, serveWeb: false, before: [lazyReminders] });
