# Mr. Antt architecture

## Scope and principles

Mr. Antt is a single Next.js application with a modular, feature-based codebase. Business rules stay in server-side feature services, persistence is behind feature repositories, and external providers are adapters. The App Router is the HTTP and page boundary, not the home for domain logic. React Server Components are the default; Client Components are limited to interactive editor, upload, and QR experiences.

## Current foundation

- Next.js 16.5.3 App Router, React 19, TypeScript strict mode, and Tailwind CSS 4.
- The existing top-level `app/` directory is retained. Next.js supports this layout, and moving it under `src/` has no functional benefit for the existing repository.
- Cache Components and partial prefetching are already enabled. Private account data must never enter a shared cache. Public template catalogue content may be cached once implemented; draft and account reads remain request/user scoped.
- Environment values are read on the server at the service boundary. Public values use the `NEXT_PUBLIC_` prefix only when they must be sent to the browser.

## Planned modules and dependencies

```text
app routes/layouts ──> feature UI and orchestration ──> feature services
                                                    ├──> repositories ──> Prisma/Neon
                                                    └──> provider ports ──> Clerk, Cloudinary,
                                                                          Macropay, optional Redis
templates registry/components ──> editor preview and public renderer
shared UI, validation, errors, config, and infrastructure are leaf dependencies
```

- `app/`: route groups for marketing, authentication, dashboard, editor, published pages, checkout, and route handlers. Routes authenticate/validate and delegate to a feature service.
- `features/`: business capabilities (authentication/users, templates, projects, editor, media, publishing, subscriptions, payments, QR codes, dashboard, usage). Each owns schemas, types, services, and repositories as needed.
- `templates/`: a registry of versioned template definitions, defaults, editable field metadata, and preview/published renderers. Templates do not access the database or providers.
- `lib/`: adapters and shared infrastructure (Prisma singleton, Clerk, Cloudinary, payment providers, optional Redis, validation, security, errors, utilities). Feature services call narrow interfaces rather than provider SDKs directly.
- `config/`: environment parsing and product configuration. Plan entitlements and prices ultimately come from database records; no UI is authoritative for quotas or payment state.
- `prisma/`: schema, migrations, and seed data. Prisma is the source of truth for relational shape and constraints.
- `tests/`: unit, integration, and end-to-end suites organized by behavior.

## Important boundaries

1. Browser input is untrusted. Server services derive identity from Clerk, check ownership, validate payloads, and enforce quotas.
2. Payment activation follows verified provider events only. Provider adapters normalize events; subscription services apply idempotent state transitions.
3. Publishing and QR creation are separate operations. QR allowance is atomically consumed in a database transaction; rendering/downloads of an existing QR do not consume allowance.
4. Media bytes live in Cloudinary. PostgreSQL stores ownership and media metadata. Upload signatures are short-lived and issued only after server validation.
5. Guest draft ownership uses an unguessable capability token and a claim flow; project IDs alone are not authorization.
6. Template configuration is versioned JSON validated by template-specific schemas. Renderer and editor consume the same registry contract, while persisted project data stays separate from transient editor state.

## Data model decisions to carry into schema design

Use UUID/CUID identifiers for internal records and unique provider identifiers for external events. Store money as integer minor units plus ISO currency. Store `qrLimit` and plan features on plan records, and record each QR consumption as a durable usage event. Use a unique `(provider, eventId)` webhook constraint for idempotency. Keep stable project slugs unique globally and retain them through edits. Use soft deletion/status fields for user-owned resources where auditability or references matter; make cascades explicit and avoid cascading project deletion into shared media. Migrations are reviewed and deployed explicitly.

## Phase 1 implementation decisions

- Keep dependencies unchanged until a feature needs them, avoiding an unverified bulk install.
- Add a `typecheck` command alongside the existing lint/build commands.
- Keep service configuration optional at startup; a missing integration credential should fail only when that integration is invoked.
- Record the exact Next.js version's conventions in this document: route files define public URLs, route groups do not affect URLs, and dynamic request APIs/cached functions require the installed Cache Components rules.

## Phase 2 database/authentication decisions

- The schema uses Prisma 7's `prisma-client` generator with output under `generated/prisma` and a Node PostgreSQL adapter. Runtime uses `DATABASE_URL` (Neon pooled connection); Prisma CLI migrations use `DIRECT_DATABASE_URL` (unpooled connection).
- Guest drafts store only a hash of a random ownership capability and an expiry. User-owned queries must still filter by the authenticated database user ID.
- Plan price, currency, billing interval, and paid allowances are nullable until configured. All seeded plans are inactive; Starter's requested initial allowance is 2. The app must reject activation of incomplete plans.
- User deletion is soft in the application and initiated by a verified Clerk webhook. Provider/event uniqueness and a transaction make repeated Clerk webhook deliveries safe.
- Subscription IDs are unique within a provider, and usage reference IDs are unique per usage type so retries cannot consume the same QR allowance twice.
- Session identity is checked against the Clerk profile before user synchronization. Project access returns the same not-found error for absent and foreign-owned projects to avoid confirming resource existence.
- Clerk middleware and UI are enabled only when both the publishable and secret keys exist. Without them, public pages render and sign-in/sign-up show a clear unavailable state; the app does not pretend authentication succeeded.
- Prisma ORM 7.10.1 and its PostgreSQL adapter are installed. The generated client is ignored as a build artifact and recreated by `postinstall`; migration SQL is checked in and was verified against a fresh offline schema diff. Database application and integration tests still require a Neon URL.
- Prisma client initialization is lazy so builds and public routes do not require database credentials. The client is cached in the module in production and also on `globalThis` during development to avoid duplicate connections across hot reloads.
- Prisma integration tests use a separate `TEST_DATABASE_URL` and the `tsx` runner so Node can load Prisma 7's generated TypeScript client and its extensionless imports. The suite skips when the isolated test URL is absent; it never falls back to the application database URL.
- Clerk webhook persistence is behind a feature-owned Prisma repository. This lets the verified Route Handler focus on signature validation and event normalization while the service handles idempotency and integration tests exercise the actual database transaction adapter.
- Each project stores the registry template version it was created with. Published rendering resolves both template slug and version, so adding a newer template definition does not silently change earlier projects.
- Editor state is a per-editor Zustand store initialized from the selected registry definition or saved project. Undo/redo history remains in memory; browser storage provides recovery while server-backed project records persist drafts. Media controls currently manage HTTPS/local references; Cloudinary upload and ownership are added in Phase 6.

## Phase 5 project and publishing decisions

- Guest capability lifetime is seven days. Only a hash is stored in PostgreSQL; the raw token is an HTTP-only project cookie. Authenticated access atomically claims a matching guest draft and clears its guest capability.
- Project APIs validate template content, theme, and sticker configuration against the project's pinned template version. Authenticated identity comes from the verified Clerk session, while guest identity comes from the capability cookie.
- Publishing is authenticated and separate from draft saving. A first publish assigns a readable random-suffix slug; edits and unpublish/republish retain the existing slug. Unpublishing only switches status to DRAFT, so the URL is not reassigned.
- Project deletion is soft archival. Media cleanup is deferred to Phase 6 so shared or referenced Cloudinary assets are not accidentally removed.
- The editor retains local draft recovery and adds PostgreSQL create/update with debounced account-backed saves, explicit publish, and unpublish controls. A guest draft is claimed when an authenticated user opens/saves/publishes it.

## Phase 6 media decisions

- Uploads go directly from the browser to Cloudinary. The server signs only fixed, allowlisted parameters after project access, MIME, and declared byte-size validation; the client cannot choose the Cloudinary public ID or upload resource type.
- Image uploads use Cloudinary's `image` resource type; audio uses `video`, as required by Cloudinary. The server checks the signed upload response and then fetches authoritative asset metadata from the authenticated Admin API before recording it.
- `MediaAsset` can belong to a Clerk user or an unclaimed guest project capability. Project claiming transfers its guest media rows in the same database transaction, preventing media from being stranded during a claim race.
- Invalid or unrecordable uploads are best-effort destroyed. Explicit asset deletion is denied while any active project document references the secure URL; it deletes the Cloudinary object before removing its metadata row.
- Upload type and byte limits default to 10 MiB for images and 25 MiB for audio and can be changed through server environment variables. Upstash rate limiting is optional; when configured, the signature endpoint allows 20 signatures per owner per ten-minute window and fails closed if Redis is unavailable.
- Cloudinary API base URL defaults to the global endpoint and can be set to the official EU or AP endpoint for a regional product environment. Arbitrary hosts are rejected.
- No new Cloudinary SDK dependency is required: the integration uses Node crypto and Cloudinary's documented signed REST APIs behind `lib/cloudinary`.

## Phase 7 subscription and payment decisions

- Subscription plan price, ISO currency, recurring interval, allowance, and activation state are read from PostgreSQL. Checkout rejects inactive or incomplete plans; seed plans remain inactive until the owner supplies product values.
- `features/subscriptions` owns plan availability, current subscription, checkout orchestration, and cancellation. `features/payments` owns verified event processing. `lib/payments` contains provider adapters behind a small provider interface.
- Macropay uses the official bearer-token API with an Organization Access Token, `POST /v1/checkouts/` with a provider-mapped plan product ID, and `external_customer_id` set to the server-derived Mr. Antt user ID. The `PaymentPlanProduct` relation maps each provider's product ID to a local plan; monthly and yearly products are configured separately with exact price, currency, and interval.
- Macropay Standard Webhooks are verified from the raw request body with `webhook-id`, `webhook-timestamp`, and `webhook-signature`; the versioned HMAC-SHA256 signature has a five-minute timestamp tolerance. Webhook events trigger server-side retrieval of authoritative order, subscription, and customer records before transaction processing.
- Plan changes are handled through a short-lived Macropay customer portal session created server-side with `POST /v1/customer-sessions/` and the internal user ID as `external_customer_id`. The provider portal owns proration; Mr. Antt applies the new plan only after a matching paid order.
- Order amount, currency, subscription, product, provider customer external ID, plan price, and interval are checked against PostgreSQL. A paid order activates or renews entitlements; QR usage resets only after a paid order advances the verified billing period. Macropay's `subscription.past_due` event moves access to the existing past-due policy. Scheduled cancellation retains access until `subscription.revoked`; the dashboard cancellation path invokes Macropay's immediate revoke endpoint.
- The webhook event receipt and subscription/payment changes share a Prisma transaction. Duplicate delivery IDs and duplicate paid-order IDs are idempotent. Plan changes are staged from subscription updates and applied to entitlement only when the matching paid order arrives.
- Mock checkout is available only outside production when `PAYMENT_PROVIDER=mock`. It signs simulated provider events server-side, verifies them using the mock adapter, then passes them through the same webhook processor; it cannot activate a subscription by client assertion.
- An additive migration stores the Macropay product ID on each subscription plan. Product IDs are nullable so database plans stay inactive until owner configuration is complete.

## Phase 8 QR code decisions

- A user can have one QR record per project. Repeated generation requests return that row and do not consume another allowance. Public destination URLs use the stable published project slug.
- `Subscription.qrUsed` is the atomic allowance counter for the current billing period. Generation updates it with `updateMany` conditioned on `qrUsed < plan.qrLimit`, in a serializable transaction that also validates project ownership/publication and writes the QR plus `UsageRecord`. Serialization conflicts retry; unique conflicts return the existing project QR when applicable.
- `qrUsed` resets only when a verified provider subscription event advances `currentPeriodStart`. Payment redirects and client requests cannot reset or grant allowance.
- QR disabling keeps the record and usage intact. Re-downloading, copying, and sharing existing records are client-side actions and do not call the generation endpoint.
- A disabled QR cannot be exported from the app again. Physical or previously downloaded QR images cannot be revoked because they point directly to the published website URL.
- QR output is rendered in the browser from stored destination/design metadata using `qrcode`; no generated image binary is stored in PostgreSQL or Cloudinary. Foreground/background colors require a WCAG-style 4.5:1 luminance ratio as a conservative scanability check.
- An additive migration adds the counter and unique `(userId, projectId)` index. Applying this migration and exercising the serializable concurrency test still requires an isolated database.

## Phase 9 dashboard decisions

- Dashboard pages live under `app/(dashboard)/dashboard` and share a server-protected layout that verifies Clerk and synchronizes the current user before rendering private account data.
- Overview and usage queries stay in `features/dashboard`; their repositories filter by the server-derived database user ID. Projects and QR lists continue to use their existing feature APIs/services, including cursor pagination.
- Website actions use existing publish, unpublish, archive, and editor APIs. QR actions use the existing QR feature. The dashboard does not copy business rules into presentation components.
- Subscription checkout and cancellation use the existing subscription APIs; payment history is read from the subscription response. Prices render through `Intl.NumberFormat` based on each configured currency's fraction digits.
- Account profile and sign-in settings are delegated to Clerk's `UserProfile` component so verified identity changes remain owned by the authentication provider rather than being written directly to PostgreSQL.
- Phase 9 adds no schema changes. Integration coverage uses an injected Prisma client and requires the existing isolated test database setup.

## Phase 10 verification and deployment decisions

- Playwright is configured for public browser journeys that do not need external credentials: template discovery/preview, editor local-draft recovery, and response security headers. Authenticated dashboard and paid checkout browser tests require configured Clerk/provider fixtures and remain environment-gated.
- Security headers are set through the installed Next.js `headers()` config API: MIME sniffing disabled, framing denied, a cross-origin referrer policy, and unused camera/microphone/geolocation disabled. CSP and HSTS are not added here because Clerk and deployment host/origin settings need environment-specific policy decisions.
- QR generation uses the optional shared Upstash REST limiter at ten requests per actor per ten minutes. If Redis is absent, the core service remains usable and database allowance is still authoritative. If Redis is configured but errors, generation fails closed.
- Production deployment runs `prisma migrate deploy` as a deliberate release step, separate from Vercel build/runtime. Preview uses isolated provider/database configuration.
- Phase 10 adds no database schema changes.

## Risks and unresolved product inputs

No plan prices/currencies, final paid QR limits, billing intervals, retention windows for guest drafts, or production payment provider eligibility have been supplied. Seed/configuration and UI must leave these values configurable rather than inventing them. Macropay code is implemented against its official API contract, but live sandbox/production behavior still requires merchant credentials, configured products, and a verified webhook endpoint.
