import { getPrismaClient } from "@/lib/prisma/client";

export function listActivePlans() {
  return getPrismaClient().subscriptionPlan.findMany({ where: { isActive: true }, include: { paymentProducts: true }, orderBy: { priceMinor: "asc" } });
}

export function findActivePlan(planId: string) {
  return getPrismaClient().subscriptionPlan.findFirst({ where: { id: planId, isActive: true }, include: { paymentProducts: true } });
}

export function findCurrentSubscription(userId: string) {
  return getPrismaClient().subscription.findFirst({
    where: { userId, status: { in: ["INCOMPLETE", "ACTIVE", "PAST_DUE", "UNPAID"] } },
    orderBy: { updatedAt: "desc" },
    include: { plan: true, payments: { orderBy: { createdAt: "desc" }, take: 10 } },
  });
}

export function cancelSubscriptionRecord(userId: string, subscriptionId: string) {
  return getPrismaClient().subscription.findFirst({ where: { id: subscriptionId, userId } });
}

export function markSubscriptionCancelled(subscriptionId: string) {
  return getPrismaClient().subscription.update({ where: { id: subscriptionId }, data: { status: "CANCELLED", cancelAtPeriodEnd: false } });
}
