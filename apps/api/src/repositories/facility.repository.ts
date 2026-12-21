import { prisma } from "../data/prisma.js";
import { toDbDate } from "../domain/time.js";

export const facilityRepo = {
  list: () =>
    prisma.facility.findMany({
      orderBy: { id: "asc" },
      include: { sports: { include: { sport: true } } },
    }),

  findById: (id: number) =>
    prisma.facility.findUnique({ where: { id }, include: { sports: { include: { sport: true } } } }),

  sports: () => prisma.sport.findMany({ orderBy: { name: "asc" } }),

  sportById: (id: number) => prisma.sport.findUnique({ where: { id } }),

  timetableFor: (facilityId: number, weekday: number) =>
    prisma.timetableEntry.findMany({ where: { facilityId, weekday } }),

  blocksOn: (facilityId: number, date: string) =>
    prisma.slotBlock.findMany({ where: { facilityId, date: toDbDate(date) } }),

  addBlock: (facilityId: number, date: string, startHour: number, reason: string) =>
    prisma.slotBlock.upsert({
      where: { facilityId_date_startHour: { facilityId, date: toDbDate(date), startHour } },
      create: { facilityId, date: toDbDate(date), startHour, reason },
      update: { reason },
    }),

  removeBlock: (id: number) => prisma.slotBlock.delete({ where: { id } }),

  upcomingBlocks: (from: string) =>
    prisma.slotBlock.findMany({
      where: { date: { gte: toDbDate(from) } },
      include: { facility: { select: { name: true } } },
      orderBy: [{ date: "asc" }, { startHour: "asc" }],
    }),
};
