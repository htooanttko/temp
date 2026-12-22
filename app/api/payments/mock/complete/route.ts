import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureCurrentUser } from "@/features/users/services/ensure-current-user";
import { findActivePlan } from "@/features/subscriptions/repositories/prisma-subscriptions";
import { isPlanCheckoutEligible } from "@/features/subscriptions/services/subscription-service";
import { processPaymentWebhook } from "@/features/payments/services/process-payment-webhook";
import { MockPaymentProvider } from "@/lib/payments/mock-provider";
import { getPaymentProviderName, getServerSecret } from "@/config/environment";

const inputSchema = z.object({ planId: z.string().min(1).max(64) }).strict();

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production" || getPaymentProviderName() !== "mock") {
    return NextResponse.json({ error: "Mock checkout is unavailable." }, { status: 404 });
  }
  try {
    const raw: unknown = await request.json();
    const parsed = inputSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Invalid plan selection." }, { status: 400 });
    const user = await ensureCurrentUser();
    const plan = await findActivePlan(parsed.data.planId);
    if (!plan || !isPlanCheckoutEligible(plan) || plan.priceMinor === null || !plan.currency || plan.billingInterval === null || plan.billingInterval === "ONE_TIME") {
      return NextResponse.json({ error: "This plan is not available for checkout." }, { status: 422 });
    }
    const subscriptionId = `sub_mock_${crypto.randomUUID()}`;
    const orderId = `ord_mock_${crypto.randomUUID()}`;
    const periodStart = new Date();
    const periodEnd = new Date(periodStart.getTime() + (plan.billingInterval === "YEARLY" ? 31_536_000_000 : 2_592_000_000));
    const remoteSubscription = {
      id: subscriptionId,
      customer_id: `cus_mock_${user.id}`,
      product_id: `mock_${plan.id}`,
      plan_id: plan.id,
      amount: plan.priceMinor,
      currency: plan.currency.toLowerCase(),
      recurring_interval: plan.billingInterval === "YEARLY" ? "year" : "month",
      recurring_interval_count: 1,
      status: "active",
      current_period_start: periodStart.toISOString(),
      current_period_end: periodEnd.toISOString(),
      cancel_at_period_end: false,
    };
    const provider = new MockPaymentProvider();
    const events = [{
      id: `evt_mock_order_${crypto.randomUUID()}`,
      type: "order.paid",
      data: {
        kind: "PAYMENT_SUCCEEDED",
        customerExternalId: user.id,
        subscription: remoteSubscription,
        order: { id: orderId, status: "paid", subscription_id: subscriptionId, product_id: remoteSubscription.product_id, net_amount: plan.priceMinor, currency: plan.currency.toLowerCase(), created_at: new Date().toISOString() },
      },
    }];
    for (const event of events) {
      const body = JSON.stringify(event);
      const signature = createHmac("sha256", getServerSecret("MOCK_PAYMENT_SECRET")).update(body).digest("hex");
      const verified = await provider.verifyWebhook(body, new Headers({ "x-mock-signature": signature }));
      await processPaymentWebhook("mock", verified);
    }
    return NextResponse.json({ data: { status: "ACTIVE" } });
  } catch {
    return NextResponse.json({ error: "Mock checkout could not be completed." }, { status: 503 });
  }
}
