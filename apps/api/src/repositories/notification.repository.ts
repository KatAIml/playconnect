import { prisma } from "../data/prisma.js";

export const notificationRepo = {
  add: (userId: number, type: string, text: string, link?: string) =>
    prisma.notification.create({ data: { userId, type, text, link } }),

  addMany: (userIds: number[], type: string, text: string, link?: string) =>
    prisma.notification.createMany({ data: userIds.map((userId) => ({ userId, type, text, link })) }),

  list: (userId: number) =>
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 40 }),

  unreadCount: (userId: number) => prisma.notification.count({ where: { userId, read: false } }),

  markAllRead: (userId: number) =>
    prisma.notification.updateMany({ where: { userId, read: false }, data: { read: true } }),
};
