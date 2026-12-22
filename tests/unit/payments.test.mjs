import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, describe, it } from "node:test";
import { MacropayProvider } from "../../lib/payments/macropay-provider.ts";
import { MockPaymentProvider } from "../../lib/payments/mock-provider.ts";
import { isPlanCheckoutEligible } from "../../features/subscriptions/services/subscription-service.ts";

const oldEnv = { ...process.env };
afterEach(() => {
  for (const key of Object.keys(process.env)) if (!(key in oldEnv)) delete process.env[key];
  Object.assign(process.env, oldEnv);
});

describe("payment provider verification and plan rules", () => {
  it("verifies Macropay Standard Webhooks signatures and rejects invalid and stale deliveries", async () => {
    const key = Buffer.from("macropay-test-secret");
    process.env.MACROPAY_WEBHOOK_SECRET = `whsec_${key.toString("base64")}`;
    const body = JSON.stringify({ type: "checkout.created", data: { id: "chk_test" } });
    const id = "msg_test";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const digest = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
    const provider = new MacropayProvider();
    const headers = new Headers({ "webhook-id": id, "webhook-timestamp": timestamp, "webhook-signature": `v1,${digest}` });
    assert.deepEqual(await provider.verifyWebhook(body, headers), {
      eventId: id, eventType: "checkout.created", data: { kind: "IGNORE" },
    });
    headers.set("webhook-signature", `v1,${"A".repeat(44)}`);
    await assert.rejects(provider.verifyWebhook(body, headers), /signature/);
    headers.set("webhook-timestamp", "1");
    await assert.rejects(provider.verifyWebhook(body, headers), /timestamp/);
  });

  it("creates a hosted Macropay checkout using a configured product and server credentials", async () => {
    process.env.MACROPAY_ACCESS_TOKEN = "macropay_oat_test";
    const previousFetch = globalThis.fetch;
    let request;
    globalThis.fetch = async (url, init) => {
      request = { url, init };
      return new Response(JSON.stringify({ id: "chk_test", url: "https://checkout.macropay.ai/c/chk_test" }), { status: 201 });
    };
    try {
      const result = await new MacropayProvider().createCheckoutSession({
        userId: "user_test", email: "user@example.test",
        plan: { id: "plan_test", name: "Starter monthly", providerProductId: "product_test", priceMinor: 1200, currency: "USD", interval: "MONTHLY" },
        successUrl: "https://mrantt.test/checkout/success?checkout_id={CHECKOUT_ID}", cancelUrl: "https://mrantt.test/checkout/cancelled",
      });
      assert.deepEqual(result, { id: "chk_test", url: "https://checkout.macropay.ai/c/chk_test" });
      assert.equal(request.url, "https://api.macropay.ai/v1/checkouts/");
      assert.equal(request.init.headers.authorization, "Bearer macropay_oat_test");
      assert.deepEqual(JSON.parse(request.init.body), {
        products: ["product_test"],
        success_url: "https://mrantt.test/checkout/success?checkout_id={CHECKOUT_ID}",
        return_url: "https://mrantt.test/checkout/cancelled",
        external_customer_id: "user_test",
        customer_email: "user@example.test",
        allow_trial: false,
        allow_discount_codes: false,
        metadata: { userId: "user_test", planId: "plan_test" },
      });
    } finally {
      globalThis.fetch = previousFetch;
    }
  });

  it("uses the documented subscription revoke API with bearer authorization", async () => {
    process.env.MACROPAY_ACCESS_TOKEN = "macropay_oat_test";
    const previousFetch = globalThis.fetch;
    let request;
    globalThis.fetch = async (url, init) => {
      request = { url, init };
      return new Response(null, { status: 200 });
    };
    try {
      await new MacropayProvider().cancelSubscription("sub_test");
      assert.equal(request.url, "https://api.macropay.ai/v1/subscriptions/sub_test");
      assert.equal(request.init.method, "DELETE");
      assert.equal(request.init.headers.authorization, "Bearer macropay_oat_test");
    } finally {
      globalThis.fetch = previousFetch;
    }
  });

  it("creates a server-authenticated Macropay customer portal session", async () => {
    process.env.MACROPAY_ACCESS_TOKEN = "macropay_oat_test";
    const previousFetch = globalThis.fetch;
    let request;
    globalThis.fetch = async (url, init) => {
      request = { url, init };
      return new Response(JSON.stringify({ customer_portal_url: "https://portal.macropay.ai/session/test" }), { status: 201 });
    };
    try {
      assert.deepEqual(await new MacropayProvider().createCustomerPortalSession("user_test", "https://mrantt.test/dashboard/subscription"), {
        url: "https://portal.macropay.ai/session/test",
      });
      assert.equal(request.url, "https://api.macropay.ai/v1/customer-sessions/");
      assert.equal(request.init.headers.authorization, "Bearer macropay_oat_test");
      assert.deepEqual(JSON.parse(request.init.body), { external_customer_id: "user_test", return_url: "https://mrantt.test/dashboard/subscription" });
    } finally {
      globalThis.fetch = previousFetch;
    }
  });

  it("resolves signed Macropay subscription events through authoritative server resources", async () => {
    const key = Buffer.from("macropay-test-secret");
    process.env.MACROPAY_WEBHOOK_SECRET = `whsec_${key.toString("base64")}`;
    process.env.MACROPAY_ACCESS_TOKEN = "macropay_oat_test";
    const previousFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      if (String(url).endsWith("/v1/subscriptions/sub_test")) {
        return new Response(JSON.stringify({ id: "sub_test", customer_id: "cus_test", product_id: "product_test", amount: 1200, currency: "usd", recurring_interval: "month", recurring_interval_count: 1, status: "active" }), { status: 200 });
      }
      if (String(url).endsWith("/v1/customers/cus_test")) {
        return new Response(JSON.stringify({ id: "cus_test", external_id: "mrantt-user-123" }), { status: 200 });
      }
      throw new Error("Unexpected Macropay URL");
    };
    try {
      const body = JSON.stringify({ type: "subscription.active", data: { id: "sub_test" } });
      const id = "msg_subscription";
      const timestamp = String(Math.floor(Date.now() / 1000));
      const digest = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
      const event = await new MacropayProvider().verifyWebhook(body, new Headers({
        "webhook-id": id,
        "webhook-timestamp": timestamp,
        "webhook-signature": `v1,${digest}`,
      }));
      assert.equal(event.eventType, "subscription.active");
      assert.equal(event.data.customerExternalId, "mrantt-user-123");
      assert.equal(event.data.subscription.product_id, "product_test");
    } finally {
      globalThis.fetch = previousFetch;
    }
  });

  it("verifies only events with the development mock secret", async () => {
    process.env.NODE_ENV = "development";
    process.env.MOCK_PAYMENT_SECRET = "mock_test";
    const body = JSON.stringify({ id: "evt_mock", type: "customer.subscription.created", data: { object: { id: "sub_mock" } } });
    const signature = createHmac("sha256", "mock_test").update(body).digest("hex");
    assert.equal((await new MockPaymentProvider().verifyWebhook(body, new Headers({ "x-mock-signature": signature }))).eventId, "evt_mock");
    await assert.rejects(new MockPaymentProvider().verifyWebhook(body, new Headers({ "x-mock-signature": "bad" })), /signature/);
  });

  it("requires complete database plan configuration before checkout", () => {
    const plan = { isActive: true, priceMinor: 0, currency: "USD", billingInterval: "MONTHLY", qrLimit: 2 };
    assert.equal(isPlanCheckoutEligible(plan), true);
    assert.equal(isPlanCheckoutEligible({ ...plan, priceMinor: null }), false);
    assert.equal(isPlanCheckoutEligible({ ...plan, currency: "US" }), false);
    assert.equal(isPlanCheckoutEligible({ ...plan, billingInterval: "ONE_TIME" }), false);
    assert.equal(isPlanCheckoutEligible({ ...plan, qrLimit: -1 }), false);
    assert.equal(isPlanCheckoutEligible({ ...plan, isActive: false }), false);
  });
});
