import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/prisma/client";

export function getDashboardOverviewWithClient(prisma: PrismaClient, userId: string) {
  return Promise.all([
    prisma.project.count({ where: { userId, deletedAt: null } }),
    prisma.project.count({ where: { userId, deletedAt: null, status: "PUBLISHED" } }),
    prisma.qRCode.count({ where: { userId, status: "ACTIVE" } }),
    prisma.subscription.findFirst({
      where: { userId, status: { in: ["ACTIVE", "PAST_DUE", "UNPAID", "INCOMPLETE"] } },
      orderBy: { updatedAt: "desc" },
      include: { plan: true },
    }),
    prisma.project.findMany({
      where: { userId, deletedAt: null },
      orderBy: { updatedAt: "desc" },
      take: 5,
      include: { template: { select: { slug: true } } },
    }),
  ]).then(([projectCount, publishedCount, activeQrCount, subscription, recentProjects]) => ({
    projectCount,
    publishedCount,
    activeQrCount,
    subscription,
    recentProjects,
  }));
}

export function getUsageHistoryWithClient(prisma: PrismaClient, userId: string, input: { limit: number; cursor?: string }) {
  return Promise.all([
    prisma.subscription.findFirst({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      include: { plan: { select: { name: true, qrLimit: true } } },
    }),
    prisma.usageRecord.findMany({
      where: { userId, usageType: "QR_GENERATED" },
      orderBy: { createdAt: "desc" },
      take: input.limit + 1,
      ...(input.cursor ? { skip: 1, cursor: { id: input.cursor } } : {}),
      include: { subscription: { include: { plan: { select: { name: true, qrLimit: true } } } } },
    }),
    prisma.qRCode.count({ where: { userId, status: "ACTIVE" } }),
  ]).then(([subscription, records, activeQrCount]) => ({ subscription, records, activeQrCount }));
}

export function getLiveDashboardOverview(userId: string) {
  return getDashboardOverviewWithClient(getPrismaClient(), userId);
}

export function getLiveUsageHistory(userId: string, input: { limit: number; cursor?: string }) {
  return getUsageHistoryWithClient(getPrismaClient(), userId, input);
}
