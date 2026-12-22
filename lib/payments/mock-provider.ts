import { createHmac, timingSafeEqual } from "node:crypto";
import { getServerSecret } from "@/config/environment";
import type { CheckoutInput, CheckoutResult, CustomerPortalResult, PaymentProvider, VerifiedPaymentEvent } from "@/features/payments/types/provider";

export class MockPaymentProvider implements PaymentProvider {
  readonly id = "mock" as const;
  async createCheckoutSession(input: CheckoutInput): Promise<CheckoutResult> {
    if (process.env.NODE_ENV === "production") throw new Error("Mock payments are disabled in production.");
    const params = new URLSearchParams({ userId: input.userId, planId: input.plan.id });
    return { id: `mock_${crypto.randomUUID()}`, url: `${input.successUrl.split("/checkout")[0]}/checkout/mock?${params}` };
  }
  async verifyWebhook(rawBody: string, headers: Headers): Promise<VerifiedPaymentEvent> {
    if (process.env.NODE_ENV === "production") throw new Error("Mock payments are disabled in production.");
    const expected = createHmac("sha256", getServerSecret("MOCK_PAYMENT_SECRET")).update(rawBody).digest();
    const actual = Buffer.from(headers.get("x-mock-signature") ?? "", "hex");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error("Invalid mock webhook signature.");
    const event: unknown = JSON.parse(rawBody);
    if (!event || typeof event !== "object" || !("id" in event) || typeof event.id !== "string" || !("type" in event) || typeof event.type !== "string" || !("data" in event)) throw new Error("Invalid mock event.");
    return { eventId: event.id, eventType: event.type, data: event.data };
  }
  async createCustomerPortalSession(): Promise<CustomerPortalResult> {
    throw new Error("Customer portal plan management is not available in mock payment mode.");
  }
  async cancelSubscription(): Promise<void> {
    if (process.env.NODE_ENV === "production") throw new Error("Mock payments are disabled in production.");
  }
}
