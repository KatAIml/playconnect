import { prisma } from "../../src/data/prisma.js";
import { signToken } from "../../src/services/auth.service.js";
import { addDays, today, weekday } from "../../src/domain/time.js";
import { eventBus } from "../../src/patterns/observer/event-bus.js";
import { NotificationObserver } from "../../src/patterns/observer/notification.observer.js";

let wired = false;

/** Empties the test database and creates a small, known world. */
export async function resetWorld() {
  if (!wired) { eventBus.subscribe(new NotificationObserver()); wired = true; }
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);

  const padel = await prisma.sport.create({ data: { name: "Padel", playersPerGame: 4 } });
  const football = await prisma.sport.create({ data: { name: "Football", playersPerGame: 14 } });
  const court = await prisma.facility.create({
    data: { name: "Padel Court", kind: "court", openHour: 8, closeHour: 23, pricePerHour: 40, lightsFee: 20, sports: { create: { sportId: padel.id } } },
  });
  const tomorrow = addDays(today(), 1);
  await prisma.timetableEntry.create({ data: { facilityId: court.id, weekday: weekday(tomorrow), startHour: 21, endHour: 23, label: "AUI Padel team" } });
  await prisma.bookingRule.create({ data: { id: 1, weeklyCap: 2, maxDaysAhead: 7, fullRefundHours: 24 } });

  const mk = async (email: string, name: string, role: "STUDENT" | "STAFF" = "STUDENT") => {
    const u = await prisma.user.create({
      data: {
        email, name, role, passwordHash: "x",
        interests: role === "STUDENT" ? { create: { sportId: padel.id, level: "INTERMEDIATE" } } : undefined,
        availability: role === "STUDENT" ? { create: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ weekday: d, startHour: 8, endHour: 23 })) } : undefined,
      },
    });
    return { ...u, token: `Bearer ${signToken({ id: u.id, role: u.role, name: u.name, email: u.email })}` };
  };
  const sara = await mk("s.benali@aui.ma", "Sara Benali");
  const omar = await mk("o.idrissi@aui.ma", "Omar Idrissi");
  const lina = await mk("l.chraibi@aui.ma", "Lina Chraibi");
  const nadia = await mk("n.amrani@aui.ma", "Nadia Amrani", "STAFF");
  return { padel, football, court, tomorrow, sara, omar, lina, nadia };
}

export async function makeStudents(n: number) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const u = await prisma.user.create({ data: { email: `student${i}@aui.ma`, name: `Student ${i}`, passwordHash: "x" } });
    out.push(`Bearer ${signToken({ id: u.id, role: u.role, name: u.name, email: u.email })}`);
  }
  return out;
}
