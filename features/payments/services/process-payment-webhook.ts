import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/prisma/client";
import type { VerifiedPaymentEvent } from "@/features/payments/types/provider";

type Row = Record<string, unknown>;

export async function processPaymentWebhook(provider: string, event: VerifiedPaymentEvent): Promise<{ duplicate: boolean }> {
  return processPaymentWebhookWithClient(getPrismaClient(), provider, event);
}

export async function processPaymentWebhookWithClient(prisma: PrismaClient, provider: string, event: VerifiedPaymentEvent): Promise<{ duplicate: boolean }> {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.webhookEvent.create({ data: { provider, eventId: event.eventId, eventType: event.eventType } });
      const data = row(event.data);
      if (event.eventType.startsWith("subscription.") && data?.kind === "SUBSCRIPTION_SYNC") {
        await syncSubscription(tx, provider, event.eventType, data);
      } else if (event.eventType === "order.paid" && data?.kind === "PAYMENT_SUCCEEDED") {
        await recordPaidOrder(tx, provider, data);
      }
      await tx.webhookEvent.update({ where: { provider_eventId: { provider, eventId: event.eventId } }, data: { processingStatus: "PROCESSED", processedAt: new Date() } });
    });
    return { duplicate: false };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const prior = await prisma.webhookEvent.findUnique({ where: { provider_eventId: { provider, eventId: event.eventId } }, select: { id: true } });
      if (prior) return { duplicate: true };
    }
    throw error;
  }
}

async function syncSubscription(tx: Prisma.TransactionClient, provider: string, eventType: string, data: Row) {
  const remote = row(data.subscription);
  const customerExternalId = str(data.customerExternalId);
  if (!remote || !customerExternalId) throw new Error("Verified Macropay subscription event is incomplete.");
  const normalized = await validateProviderSubscription(tx, provider, remote, customerExternalId);
  const existing = await tx.subscription.findFirst({ where: { provider, providerSubscriptionId: normalized.providerSubscriptionId } });
  if (existing && existing.userId !== normalized.userId) throw new Error("Macropay subscription ownership changed unexpectedly.");
  if (!existing && eventType !== "subscription.created" && eventType !== "subscription.active") {
    throw new Error("Macropay subscription state arrived before its creation or activation event.");
  }
  const periodStart = date(remote.current_period_start);
  const periodEnd = date(remote.current_period_end);
  const cancelAtPeriodEnd = remote.cancel_at_period_end === true;
  let status = subscriptionStatus(str(remote.status));
  if (eventType === "subscription.created") status = "INCOMPLETE";
  if (eventType === "subscription.active") status = existing?.status === "ACTIVE" ? "ACTIVE" : existing?.status === "PAST_DUE" ? "PAST_DUE" : "INCOMPLETE";
  if (eventType === "subscription.past_due") status = "PAST_DUE";
  if (eventType === "subscription.revoked") {
    const periodEnd = date(remote.current_period_end);
    status = periodEnd && periodEnd <= new Date() ? "EXPIRED" : "CANCELLED";
  }
  if (eventType === "subscription.canceled") status = cancelAtPeriodEnd ? (existing?.status ?? "INCOMPLETE") : "CANCELLED";
  if (eventType === "subscription.uncanceled") status = existing?.status === "PAST_DUE" ? "PAST_DUE" : "ACTIVE";
  if (eventType === "subscription.updated") status = existing?.status ?? "INCOMPLETE";
  // Macropay emits subscription.updated at the start of a renewal before it
  // charges the cycle. Advance the allowance period only on order.paid.
  const acceptedStart = existing?.currentPeriodStart ?? periodStart;
  const acceptedEnd = eventType === "subscription.revoked" ? periodEnd : existing?.currentPeriodEnd ?? periodEnd;
  const values = {
    userId: normalized.userId,
    // A plan change is staged by Macropay before payment; only the paid order
    // below applies the new entitlement tier.
    planId: existing?.planId ?? normalized.planId,
    providerCustomerId: normalized.providerCustomerId,
    providerSubscriptionId: normalized.providerSubscriptionId,
    status,
    currentPeriodStart: acceptedStart,
    currentPeriodEnd: acceptedEnd,
    cancelAtPeriodEnd,
  };
  if (existing) await tx.subscription.update({ where: { id: existing.id }, data: values });
  else await tx.subscription.create({ data: { ...values, provider } });
}

async function recordPaidOrder(tx: Prisma.TransactionClient, provider: string, data: Row) {
  const order = row(data.order);
  const remote = row(data.subscription);
  const customerExternalId = str(data.customerExternalId);
  if (!order || !remote || !customerExternalId) throw new Error("Verified Macropay paid order is incomplete.");
  if (str(order.status) !== "paid") throw new Error("Macropay order is not confirmed paid.");
  const normalized = await validateProviderSubscription(tx, provider, remote, customerExternalId);
  const orderId = str(order.id);
  const orderSubscriptionId = str(order.subscription_id);
  const orderProductId = str(order.product_id);
  const amount = uint(order.net_amount);
  const currency = str(order.currency)?.toUpperCase();
  const createdAt = date(order.created_at) ?? new Date();
  if (!orderId || orderSubscriptionId !== normalized.providerSubscriptionId || orderProductId !== normalized.providerProductId || amount === null || currency !== normalized.currency) {
    throw new Error("Macropay order does not match the verified subscription.");
  }
  if (amount !== normalized.priceMinor) throw new Error("Macropay paid order amount differs from the configured plan.");
  const existing = await tx.subscription.findFirst({ where: { provider, providerSubscriptionId: normalized.providerSubscriptionId } });
  if (existing && existing.userId !== normalized.userId) throw new Error("Macropay order ownership changed unexpectedly.");
  const periodStart = date(remote.current_period_start);
  const periodEnd = date(remote.current_period_end);
  if (!periodStart || !periodEnd || periodEnd <= periodStart) throw new Error("Macropay subscription period is invalid.");
  const advanced = Boolean(existing?.currentPeriodStart && periodStart > existing.currentPeriodStart);
  const subscription = existing
    ? await tx.subscription.update({ where: { id: existing.id }, data: { userId: normalized.userId, planId: normalized.planId, providerCustomerId: normalized.providerCustomerId, status: "ACTIVE", currentPeriodStart: periodStart, currentPeriodEnd: periodEnd, cancelAtPeriodEnd: remote.cancel_at_period_end === true, ...(advanced ? { qrUsed: 0 } : {}) } })
    : await tx.subscription.create({ data: { provider, userId: normalized.userId, planId: normalized.planId, providerCustomerId: normalized.providerCustomerId, providerSubscriptionId: normalized.providerSubscriptionId, status: "ACTIVE", currentPeriodStart: periodStart, currentPeriodEnd: periodEnd, cancelAtPeriodEnd: remote.cancel_at_period_end === true } });
  await tx.payment.upsert({
    where: { provider_providerPaymentId: { provider, providerPaymentId: orderId } },
    update: { status: "SUCCEEDED", amountMinor: amount, currency, paidAt: createdAt, userId: normalized.userId, subscriptionId: subscription.id },
    create: { provider, providerPaymentId: orderId, userId: normalized.userId, subscriptionId: subscription.id, amountMinor: amount, currency, status: "SUCCEEDED", paidAt: createdAt },
  });
}

async function validateProviderSubscription(tx: Prisma.TransactionClient, provider: string, remote: Row, customerExternalId: string) {
  const providerSubscriptionId = str(remote.id);
  const providerCustomerId = str(remote.customer_id);
  const providerProductId = str(remote.product_id);
  const userId = customerExternalId;
  const amount = uint(remote.amount);
  const currency = str(remote.currency)?.toUpperCase();
  if (!providerSubscriptionId || !providerCustomerId || !providerProductId || amount === null || !currency) throw new Error("Macropay subscription fields are missing.");
  const planIdFromMock = provider === "mock" ? str(remote.plan_id) : null;
  const [user, plan] = await Promise.all([
    tx.user.findFirst({ where: { id: userId, status: "ACTIVE" }, select: { id: true } }),
    tx.subscriptionPlan.findFirst({ where: planIdFromMock ? { id: planIdFromMock } : { paymentProducts: { some: { provider, providerProductId } } } }),
  ]);
  if (!user || !plan || plan.priceMinor === null || plan.currency === null) throw new Error("Macropay customer or product is not configured in Mr. Antt.");
  if (plan.priceMinor !== amount || plan.currency !== currency) throw new Error("Macropay subscription amount or currency differs from the configured plan.");
  const interval = str(remote.recurring_interval);
  const count = uint(remote.recurring_interval_count);
  const expectedInterval = plan.billingInterval === "MONTHLY" ? "month" : plan.billingInterval === "YEARLY" ? "year" : null;
  if (!expectedInterval || interval !== expectedInterval || count !== 1) throw new Error("Macropay subscription billing interval differs from the configured plan.");
  return { userId: user.id, planId: plan.id, providerSubscriptionId, providerCustomerId, providerProductId, priceMinor: plan.priceMinor, currency: plan.currency };
}

function subscriptionStatus(value: string | null) {
  if (value === "active" || value === "trialing") return "ACTIVE" as const;
  if (value === "past_due") return "PAST_DUE" as const;
  if (value === "unpaid") return "UNPAID" as const;
  if (value === "canceled") return "CANCELLED" as const;
  if (value === "incomplete_expired" || value === "expired") return "EXPIRED" as const;
  if (value === "incomplete") return "INCOMPLETE" as const;
  throw new Error("Macropay returned an unsupported subscription status.");
}
function row(value: unknown): Row | null { return value && typeof value === "object" && !Array.isArray(value) ? value as Row : null; }
function str(value: unknown): string | null { return typeof value === "string" && value ? value : null; }
function uint(value: unknown): number | null { return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null; }
function date(value: unknown): Date | null { if (typeof value !== "string") return null; const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? null : parsed; }
