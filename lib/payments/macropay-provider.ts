import { createHmac, timingSafeEqual } from "node:crypto";
import { getMacropayApiBaseUrl, getServerSecret } from "@/config/environment";
import type { CheckoutInput, CheckoutResult, CustomerPortalResult, PaymentProvider, VerifiedPaymentEvent } from "@/features/payments/types/provider";

type RecordValue = Record<string, unknown>;
const subscriptionEvents = new Set([
  "subscription.created",
  "subscription.active",
  "subscription.updated",
  "subscription.canceled",
  "subscription.uncanceled",
  "subscription.past_due",
  "subscription.revoked",
]);

export class MacropayProvider implements PaymentProvider {
  readonly id = "macropay" as const;

  async createCheckoutSession(input: CheckoutInput): Promise<CheckoutResult> {
    if (!input.plan.providerProductId) throw new Error("This plan is missing its Macropay product ID.");
    const response = await this.api("/v1/checkouts/", {
      method: "POST",
      body: JSON.stringify({
        products: [input.plan.providerProductId],
        success_url: input.successUrl,
        return_url: input.cancelUrl,
        external_customer_id: input.userId,
        allow_trial: false,
        allow_discount_codes: false,
        ...(input.email ? { customer_email: input.email } : {}),
        metadata: { userId: input.userId, planId: input.plan.id },
      }),
    });
    const data = record(await response.json());
    const id = text(data?.id);
    const checkoutUrl = text(data?.url);
    if (!response.ok || !id || !isHttpsUrl(checkoutUrl)) {
      throw new Error("Macropay did not return a valid hosted checkout session.");
    }
    return { id, url: checkoutUrl };
  }

  async verifyWebhook(rawBody: string, headers: Headers): Promise<VerifiedPaymentEvent> {
    const deliveryId = headers.get("webhook-id");
    const timestampText = headers.get("webhook-timestamp");
    const signatures = headers.get("webhook-signature");
    const secret = getServerSecret("MACROPAY_WEBHOOK_SECRET");
    if (!deliveryId || !timestampText || !signatures || !/^\d+$/.test(timestampText)) {
      throw new MacropayWebhookVerificationError("Macropay webhook headers are incomplete.");
    }
    const timestamp = Number(timestampText);
    if (!Number.isSafeInteger(timestamp) || Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300) {
      throw new MacropayWebhookVerificationError("Macropay webhook timestamp is outside the allowed window.");
    }
    const encodedSecret = secret.startsWith("whsec_") ? secret.slice(6) : "";
    if (!encodedSecret) throw new Error("Macropay webhook secret has an invalid format.");
    const key = Buffer.from(encodedSecret, "base64");
    if (!key.length) throw new Error("Macropay webhook secret has an invalid format.");
    const expected = createHmac("sha256", key)
      .update(`${deliveryId}.${timestampText}.${rawBody}`)
      .digest();
    const valid = signatures.split(/\s+/).some((versionedSignature) => {
      const [version, value] = versionedSignature.split(",", 2);
      if (version !== "v1" || !value) return false;
      const actual = Buffer.from(value, "base64");
      return actual.length === expected.length && timingSafeEqual(actual, expected);
    });
    if (!valid) throw new MacropayWebhookVerificationError("Macropay webhook signature is invalid.");

    let parsed: unknown;
    try { parsed = JSON.parse(rawBody) as unknown; }
    catch { throw new MacropayWebhookVerificationError("Macropay webhook body is invalid JSON."); }
    const event = record(parsed);
    const eventType = text(event?.type);
    const payload = record(event?.data);
    if (!eventType || !payload) throw new MacropayWebhookVerificationError("Macropay webhook event has an invalid shape.");
    const data = await this.normalizeEvent(eventType, payload);
    return { eventId: deliveryId, eventType, data };
  }

  async cancelSubscription(providerSubscriptionId: string): Promise<void> {
    const response = await this.api(`/v1/subscriptions/${encodeURIComponent(providerSubscriptionId)}`, { method: "DELETE" });
    if (!response.ok) throw new Error("Macropay could not revoke the subscription.");
  }

  async createCustomerPortalSession(userId: string, returnUrl: string): Promise<CustomerPortalResult> {
    const response = await this.api("/v1/customer-sessions/", {
      method: "POST",
      body: JSON.stringify({ external_customer_id: userId, return_url: returnUrl }),
    });
    const data = record(await response.json());
    const portalUrl = text(data?.customer_portal_url);
    if (!response.ok || !isHttpsUrl(portalUrl)) throw new Error("Macropay did not return a valid customer portal URL.");
    return { url: portalUrl };
  }

  private async normalizeEvent(eventType: string, payload: RecordValue): Promise<unknown> {
    if (subscriptionEvents.has(eventType)) {
      const subscriptionId = text(payload.id);
      if (!subscriptionId) throw new Error("Macropay subscription event is missing its resource ID.");
      const subscription = await this.getResource(`/v1/subscriptions/${encodeURIComponent(subscriptionId)}`);
      const customerId = text(subscription.customer_id);
      if (!customerId) throw new Error("Macropay subscription has no customer ID.");
      const customer = await this.getResource(`/v1/customers/${encodeURIComponent(customerId)}`);
      const customerExternalId = text(customer.external_id);
      if (!customerExternalId) throw new Error("Macropay customer has no Mr. Antt external customer ID.");
      return { kind: "SUBSCRIPTION_SYNC", subscription, customerExternalId };
    }
    if (eventType === "order.paid") {
      const orderId = text(payload.id);
      if (!orderId) throw new Error("Macropay paid order event is missing its resource ID.");
      const order = await this.getResource(`/v1/orders/${encodeURIComponent(orderId)}`);
      const subscriptionId = text(order.subscription_id);
      const customerId = text(order.customer_id);
      if (!subscriptionId || !customerId) throw new Error("Macropay paid order is not linked to a subscription and customer.");
      const subscription = await this.getResource(`/v1/subscriptions/${encodeURIComponent(subscriptionId)}`);
      const customer = await this.getResource(`/v1/customers/${encodeURIComponent(customerId)}`);
      const customerExternalId = text(customer.external_id);
      if (!customerExternalId) throw new Error("Macropay customer has no Mr. Antt external customer ID.");
      return { kind: "PAYMENT_SUCCEEDED", order, subscription, customerExternalId };
    }
    return { kind: "IGNORE" };
  }

  private async getResource(path: string): Promise<RecordValue> {
    const response = await this.api(path, { method: "GET" });
    const data = record(await response.json());
    if (!response.ok || !data) throw new Error("Macropay resource lookup failed.");
    return data;
  }

  private api(path: string, init: RequestInit): Promise<Response> {
    const token = getServerSecret("MACROPAY_ACCESS_TOKEN");
    return fetch(`${getMacropayApiBaseUrl()}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...init.headers },
      cache: "no-store",
    });
  }
}

export class MacropayWebhookVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MacropayWebhookVerificationError";
  }
}

function record(value: unknown): RecordValue | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : null;
}
function text(value: unknown): string | null { return typeof value === "string" && value.length > 0 ? value : null; }
function isHttpsUrl(value: string | null): value is string {
  if (!value) return false;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}
