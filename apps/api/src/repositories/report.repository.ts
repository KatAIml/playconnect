import { prisma } from "../data/prisma.js";

export const reportRepo = {
  create: (reporterId: number, reportedId: number, reason: string) =>
    prisma.report.create({ data: { reporterId, reportedId, reason } }),

  list: () =>
    prisma.report.findMany({
      include: {
        reporter: { select: { id: true, name: true } },
        reported: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
};
