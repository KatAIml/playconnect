import { notificationRepo } from "../repositories/notification.repository.js";
import { reportRepo } from "../repositories/report.repository.js";
import { userRepo } from "../repositories/user.repository.js";
import { badRequest, notFound } from "../domain/errors.js";

export const notificationService = {
  async list(userId: number) {
    const [items, unread] = await Promise.all([notificationRepo.list(userId), notificationRepo.unreadCount(userId)]);
    return { items, unread };
  },
  markAllRead: (userId: number) => notificationRepo.markAllRead(userId),
};

/** FR-27: report a player to the Sports Center. */
export const reportService = {
  async report(reporterId: number, reportedId: number, reason: string) {
    if (reporterId === reportedId) throw badRequest("You cannot report yourself");
    if (!(await userRepo.findById(reportedId))) throw notFound("Player not found");
    return reportRepo.create(reporterId, reportedId, reason.trim().slice(0, 300));
  },
};
