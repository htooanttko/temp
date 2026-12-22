export type PaymentProviderId = "macropay" | "mock";
export type NormalizedSubscriptionStatus = "INCOMPLETE" | "ACTIVE" | "PAST_DUE" | "CANCELLED" | "EXPIRED" | "UNPAID";

export interface CheckoutInput {
  userId: string;
  email: string | null;
  plan: { id: string; name: string; providerProductId?: string; priceMinor: number; currency: string; interval: "MONTHLY" | "YEARLY" };
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutResult { id: string; url: string; }
export interface CustomerPortalResult { url: string; }
export interface VerifiedPaymentEvent { eventId: string; eventType: string; data: unknown; }

export interface PaymentProvider {
  readonly id: PaymentProviderId;
  createCheckoutSession(input: CheckoutInput): Promise<CheckoutResult>;
  createCustomerPortalSession(userId: string, returnUrl: string): Promise<CustomerPortalResult>;
  verifyWebhook(rawBody: string, headers: Headers): Promise<VerifiedPaymentEvent>;
  cancelSubscription(providerSubscriptionId: string): Promise<void>;
}
