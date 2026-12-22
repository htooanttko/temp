import { cancelSubscriptionRecord, findActivePlan, listActivePlans, findCurrentSubscription, markSubscriptionCancelled } from "@/features/subscriptions/repositories/prisma-subscriptions";
import { getPaymentProvider } from "@/lib/payments/provider";
import { getAppUrl, getPaymentProviderName } from "@/config/environment";

export class PlanUnavailableError extends Error {}

export function isPlanCheckoutEligible(plan: {
  isActive: boolean;
  priceMinor: number | null;
  currency: string | null;
  billingInterval: string | null;
  qrLimit: number | null;
}): boolean {
  return plan.isActive && Number.isSafeInteger(plan.priceMinor) && (plan.priceMinor ?? 0) >= 0
    && Boolean(plan.currency && /^[A-Z]{3}$/.test(plan.currency))
    && (plan.billingInterval === "MONTHLY" || plan.billingInterval === "YEARLY")
    && Number.isSafeInteger(plan.qrLimit) && (plan.qrLimit ?? -1) >= 0;
}

export async function getAvailablePlans() {
  const plans = await listActivePlans();
  const provider = getPaymentProviderName();
  return plans.filter((plan) => isPlanCheckoutEligible(plan) && (provider === "mock" || plan.paymentProducts.some((item) => item.provider === provider)));
}

export function getUserSubscription(userId: string) {
  return findCurrentSubscription(userId);
}

export async function createUserCustomerPortal(userId: string) {
  const subscription = await findCurrentSubscription(userId);
  if (!subscription?.providerSubscriptionId || subscription.provider !== "macropay") {
    throw new PlanUnavailableError("Customer portal management is available for active Macropay subscriptions only.");
  }
  return getPaymentProvider().createCustomerPortalSession(userId, `${getAppUrl()}/dashboard/subscription`);
}

export async function createPlanCheckout(input: { userId: string; email: string | null; planId: string }) {
  const plan = await findActivePlan(input.planId);
  if (!plan || !isPlanCheckoutEligible(plan)) throw new PlanUnavailableError("This plan is not currently available for checkout.");
  const provider = getPaymentProvider();
  const providerProductId = plan.paymentProducts.find((item) => item.provider === provider.id)?.providerProductId;
  const base = getAppUrl();
  const priceMinor = plan.priceMinor;
  const currency = plan.currency;
  const interval = plan.billingInterval;
  if (priceMinor === null || currency === null || interval === null || interval === "ONE_TIME" || (provider.id === "macropay" && !providerProductId)) throw new PlanUnavailableError("This plan is not currently available for checkout with the selected provider.");
  return provider.createCheckoutSession({
    userId: input.userId,
    email: input.email,
    plan: { id: plan.id, name: plan.name, ...(providerProductId ? { providerProductId } : {}), priceMinor, currency, interval },
    successUrl: `${base}/checkout/success?checkout_id={CHECKOUT_ID}`,
    cancelUrl: `${base}/checkout/cancelled`,
  });
}

export async function cancelUserSubscription(input: { userId: string; subscriptionId: string }) {
  const subscription = await cancelSubscriptionRecord(input.userId, input.subscriptionId);
  if (!subscription) throw new Error("Subscription not found.");
  if (!subscription.providerSubscriptionId) throw new Error("This subscription cannot be cancelled yet.");
  await getPaymentProvider().cancelSubscription(subscription.providerSubscriptionId);
  return markSubscriptionCancelled(subscription.id);
}
