import { prisma } from "../data/prisma.js";

export const ruleRepo = {
  /** The single settings row; created with defaults the first time. */
  get: () => prisma.bookingRule.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} }),

  update: (data: { weeklyCap?: number; maxDaysAhead?: number; fullRefundHours?: number }) =>
    prisma.bookingRule.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data }),
};
