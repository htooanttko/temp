import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/prisma/client";
import { getDashboardOverviewWithClient, getUsageHistoryWithClient } from "@/features/dashboard/repositories/prisma-dashboard";

export function calculateUsagePercent(used: number, limit: number): number {
  if (!Number.isFinite(used) || !Number.isFinite(limit) || limit <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((used / limit) * 100)));
}

export async function getDashboardOverview(userId: string, prisma: PrismaClient = getPrismaClient()) {
  const result = await getDashboardOverviewWithClient(prisma, userId);
  return {
    counts: { projects: result.projectCount, publishedWebsites: result.publishedCount, qrCodes: result.activeQrCount },
    subscription: result.subscription ? {
      id: result.subscription.id,
      status: result.subscription.status,
      planName: result.subscription.plan.name,
      qrLimit: result.subscription.plan.qrLimit ?? 0,
      qrUsed: result.subscription.qrUsed,
      periodEnd: result.subscription.currentPeriodEnd,
      cancelAtPeriodEnd: result.subscription.cancelAtPeriodEnd,
    } : null,
    recentProjects: result.recentProjects,
  };
}

export async function getUsageSummary(userId: string, input: { limit?: number; cursor?: string } = {}, prisma: PrismaClient = getPrismaClient()) {
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 50);
  const { subscription, records, activeQrCount } = await getUsageHistoryWithClient(prisma, userId, { limit, cursor: input.cursor });
  const hasMore = records.length > limit;
  const items = records.slice(0, limit);
  const qrLimit = subscription?.plan.qrLimit ?? 0;
  const qrUsed = subscription?.qrUsed ?? 0;
  return {
    plan: subscription ? { name: subscription.plan.name, status: subscription.status, qrLimit, qrUsed, periodEnd: subscription.currentPeriodEnd } : null,
    activeQrCount,
    percent: calculateUsagePercent(qrUsed, qrLimit),
    records: items,
    nextCursor: hasMore ? items.at(-1)?.id ?? null : null,
  };
}
