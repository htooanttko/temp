# 0005 — Subscription and payment processing

## Decision

Keep subscription business logic provider-independent. Store plan prices and allowances in PostgreSQL and activate subscription/payment state only from verified provider events processed transactionally.

## Reasons

The product has not supplied prices, billing intervals, currencies, or final paid allowances. Plans therefore stay inactive until a maintainer configures all required values. This avoids presenting invented commercial terms and ensures checkout cannot silently proceed with partial plan data.

Provider checkout success redirects cannot prove payment. Only provider-authenticated webhook events can activate or change entitlements. The webhook receipt and state changes commit in one transaction, and `(provider, eventId)` uniqueness protects retries. A missing subscription for a lifecycle event must fail transactionally to permit provider retry.

## Cancellation policy

The dashboard cancellation operation uses Macropay's documented immediate revoke API and marks local state only after provider success. If a customer cancels through Macropay at period end, keep entitlement active while `cancel_at_period_end` is true and revoke it when `subscription.revoked` arrives. Plan changes open a customer-scoped Macropay portal session; provider proration remains Macropay-owned, while Mr. Antt changes entitlement after a matching `order.paid` event.

## Development payments

The mock adapter is selected explicitly with `PAYMENT_PROVIDER=mock`, requires `MOCK_PAYMENT_SECRET`, and refuses production. The local completion endpoint derives the user from Clerk, loads the selected plan from the database, creates signed mock events, verifies them, and runs the normal webhook processor. The browser never submits a claimed payment status.

## Consequences

- Macropay's official API uses bearer Organization Access Tokens (or OAuth 2.0 for partner applications), hosted checkout sessions created with product IDs and `external_customer_id`, `/v1` subscription/order/customer resources, and Standard Webhooks signatures. The adapter follows the first-party integration path and uses Node's crypto for the exact documented raw-body signature format.
- Paid-order events are authoritative for activation and renewal. A subscription update can advertise a new period before its renewal charge succeeds, so the application does not advance the billing period or reset QR usage until `order.paid`. Failed renewal events set `PAST_DUE`; Macropay's retry/dunning remains provider-managed. The verified subscription and customer resource lookups are cross-checked with configured plan price, currency, interval, and owner before transaction writes.
- Merchant configuration still requires an Organization Access Token with checkout, customer/order/subscription read, and subscription write scopes; one matching Macropay product ID per plan/interval; and a webhook endpoint signing secret. Sandbox checkout and real webhook delivery require merchant credentials and must be completed before production use.
- Seeded plans are not checkout-ready until price, currency, interval, and QR allowance are configured and the plan is activated.
- The test database integration suite must run against an isolated migrated database. Live Macropay sandbox checkout and webhook verification require a merchant sandbox account, configured products, and endpoint secret.
