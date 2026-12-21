import { createServer } from "node:http";
import { env } from "./config/env.js";
import { createApp } from "./app.js";
import { createSocketServer } from "./realtime/socket.js";
import { eventBus } from "./patterns/observer/event-bus.js";
import { NotificationObserver } from "./patterns/observer/notification.observer.js";
import { RealtimeObserver } from "./patterns/observer/realtime.observer.js";
import { startReminderJob } from "./jobs/reminders.js";

const http = createServer(createApp());
const io = createSocketServer(http);

// Observer pattern wiring: who reacts to domain events
eventBus.subscribe(new NotificationObserver());
eventBus.subscribe(new RealtimeObserver(io));

startReminderJob();

http.listen(env.port, () => {
  console.log(`PlayConnect API on http://localhost:${env.port} (AI assistant: ${env.anthropicApiKey ? "Claude" : "rule-based"})`);
});
