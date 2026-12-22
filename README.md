# Mr. Antt

Mr. Antt is a personalised website builder. This repository starts from the Next.js 16.5.3 App Router starter and is being developed in phases. See [the implementation checklist](docs/implementation-checklist.md) for status and [the architecture document](docs/architecture.md) for module boundaries.

## Prerequisites

- Node.js 20.9 or newer
- npm (the repository uses `package-lock.json`)
- Neon PostgreSQL and provider credentials when those integrations are implemented

## Local development

```bash
cp .env.example .env
# Set DIRECT_DATABASE_URL before install so Prisma Client generation can load the config.
npm ci
npm run dev
```

Open <http://localhost:3000>. Clerk UI and middleware remain disabled until both Clerk keys are set. Prisma Client generation during `npm ci` requires `DIRECT_DATABASE_URL` in `.env`; runtime database operations also require `DATABASE_URL`.

## Commands

```bash
npm run dev       # Start development server
npm run lint      # Run ESLint
npm run typecheck # Check TypeScript without emitting files
npm run build     # Create production build
npm run test:unit # Run unit tests
npm run test:e2e # Run browser tests (install Chromium with npx playwright install chromium)
npm run db:validate # Validate Prisma schema
npm run db:generate # Generate Prisma Client
npm run db:migrate  # Apply/create a development migration
npm run db:deploy   # Apply committed migrations in production
npm run db:seed     # Seed templates and configurable plans
npm run test:integration # Run database integration checks when TEST_DATABASE_URL is set
```

## Architecture and implementation status

The application uses feature-owned business logic under `features/`, shared adapters under `lib/`, route composition under `app/`, a versioned template registry under `templates/`, and Prisma migrations under `prisma/`. Gift and Apology templates are available at `/templates` with individual previews. Published projects render at `/p/[slug]` using their saved template version. The editor is available at `/editor/new/gift` and `/editor/new/apology` with browser-local draft recovery. Routes validate input and delegate to feature services; services enforce authentication, ownership, quotas, and state transitions. External integrations remain behind adapters. Read [docs/architecture.md](docs/architecture.md) and [docs/implementation-checklist.md](docs/implementation-checklist.md) for decisions and phase status.

The Clerk SDK integration includes `/sign-in`, `/sign-up`, a root `proxy.ts`, and the verified sync endpoint at `/api/webhooks/clerk`. Configure Clerk publishable/secret keys and the webhook signing secret before using these routes. User IDs for server operations come from Clerk's verified `auth()` session. Prisma ORM 7.10.1 is configured; schema validation, client generation, and the initial migration have passed offline checks. The migration still needs to be applied to a development Neon branch.

Project drafts use `/api/projects`. Guest drafts use a seven-day, project-specific HTTP-only capability cookie and can be claimed by a signed-in user. The editor saves server-backed projects with debounced updates. Publishing requires Clerk authentication, assigns a stable `/p/[slug]` URL, and can be reversed without releasing the slug. Configure Neon and Clerk to use these flows; browser recovery remains available without database credentials.

The editor's image and audio uploads go directly to Cloudinary with signed, project-scoped upload parameters. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`; optionally set `CLOUDINARY_API_BASE_URL` to the official global, EU, or AP API endpoint for the account. Upload limits default to 10 MiB for images and 25 MiB for audio. Upload completion verifies the Cloudinary response and Admin API metadata before recording the asset. If both Upstash REST variables are set, upload signature issuance is rate-limited; without them, upload functionality remains available without the shared rate limiter.

Authenticated owners can generate/manage QR codes at `/qr` or from the published project editor. QR allowance is checked and consumed on the server in the same transaction that creates its record. PNG/SVG export, copying, and sharing an existing QR do not consume another allowance. Disabling a QR does not refund usage. Apply the QR quota migration before deploying this feature.

The authenticated dashboard is available at `/dashboard`. It includes overview, website management, QR codes, subscription/payment history, usage records, and account settings. Dashboard ownership is checked server-side; profile/sign-in changes are handled by Clerk's `UserProfile` component.

Implemented integrations include Prisma/Neon, Clerk, Cloudinary, Macropay checkout and subscription webhooks, optional Upstash rate limiting, and a development-only mock payment adapter. Plans remain inactive until configured in the database. No real credentials belong in source control.

### Payments in development

Macropay uses an Organization Access Token as a server-only bearer credential. Set `MACROPAY_ACCESS_TOKEN`, `MACROPAY_WEBHOOK_SECRET`, and optionally `MACROPAY_API_BASE_URL=https://sandbox-api.macropay.ai` for sandbox. Leave the base URL at `https://api.macropay.ai` for production. The integration uses Macropay's documented `POST /v1/checkouts/`, `GET /v1/orders/{id}`, `GET /v1/subscriptions/{id}`, `GET /v1/customers/{id}`, and `DELETE /v1/subscriptions/{id}` operations. Webhooks use the Standard Webhooks `webhook-id`, `webhook-timestamp`, and `webhook-signature` headers, raw-body HMAC SHA-256, and a five-minute timestamp window.

In the Macropay dashboard, create recurring products for every monthly/yearly plan variant. Add a `PaymentPlanProduct` row mapping each local plan to its Macropay product ID, set the plan's exact minor-unit price, ISO currency, and billing interval to match, then activate it. Register `/api/webhooks/macropay` and subscribe to `subscription.created`, `subscription.active`, `subscription.updated`, `subscription.canceled`, `subscription.uncanceled`, `subscription.past_due`, `subscription.revoked`, and `order.paid`. Store the endpoint signing secret in `MACROPAY_WEBHOOK_SECRET`. The API token needs `checkouts:write`, `customer_sessions:write`, `orders:read`, `customers:read`, and `subscriptions:read`/`subscriptions:write` scopes. Macropay test mode must be used to verify these settings before production.

Only a signature-verified event followed by a server-side Macropay resource lookup can change a subscription. Customer `external_id` must match the Mr. Antt database user ID. Order amount, currency, product, and subscription must match the configured plan before activation. Renewal periods and QR quota reset only after `order.paid`; Macropay reports renewal payment failure with `subscription.past_due` and retries it. Users can open Macropay's customer portal from the subscription dashboard to change products/plans; Mr. Antt applies the new plan after the corresponding paid order. A period-end cancellation remains active until `subscription.revoked`; the dashboard cancellation API calls Macropay's documented immediate revoke operation. See [decision 0005](docs/decisions/0005-subscriptions-payments.md).

For a local signed test flow, set `PAYMENT_PROVIDER=mock` and a strong `MOCK_PAYMENT_SECRET` while `NODE_ENV` is not `production`. Configure a plan in PostgreSQL with an uppercase three-letter currency, non-negative integer minor-unit price, `MONTHLY` or `YEARLY` interval, non-negative QR allowance, and `isActive=true`. The mock checkout page has a button that submits only the plan ID; the server derives the Clerk user and processes signed mock subscription and paid-order events. Never enable the mock provider in production.

## Neon and Prisma database setup

Create a Neon project and branch for local development. In the Neon Console, open **Connect** and copy both connection strings for the same database and branch:

- Enable **Connection pooling** and put that string in `DATABASE_URL`. Its hostname includes `-pooler`; this is for application runtime connections.
- Disable **Connection pooling** and put that string in `DIRECT_DATABASE_URL`. Prisma CLI migrations use the direct connection.
- Keep SSL parameters included by Neon. Do not add credentials to source files or paste connection strings into logs or issue reports.

Neon recommends pooled connections for web/serverless runtime traffic and direct connections for migrations. See [Neon's connection pooling guide](https://neon.com/docs/connect/connection-pooling) and [Prisma ORM 7 with Neon](https://www.prisma.io/docs/orm/v7/overview/databases/neon).

Copy `.env.example` to `.env`, then fill in both database variables. Prisma loads `.env` for CLI configuration. Keep development and production on separate Neon branches/databases. The Prisma config reads `DIRECT_DATABASE_URL`; the Prisma PostgreSQL adapter reads `DATABASE_URL`. `npm ci` and deployments generate the Prisma Client through the `postinstall` script; generation does not connect to the database.

Initialize and seed a development database:

```bash
npx prisma validate
npx prisma migrate dev --name init
npx prisma generate
npx prisma db seed
```

`migrate dev` creates a checked-in migration and updates only the configured development database. Commit the generated migration. For production, configure the production direct URL in the deployment environment and run `npx prisma migrate deploy` as a deliberate release step before serving code that requires the new schema. Do not use `prisma migrate reset` or `prisma db push` against production.

For recovery, keep migrations in version control and take a database backup before production schema changes. Neon supports branching and point-in-time restore according to the selected project plan; also keep periodic logical exports where required by the product's recovery objectives. Restore into a separate branch/database first, verify the restored records, then redirect the application only through a planned deployment.

Database integration tests use only `TEST_DATABASE_URL`, which must point to an isolated development branch or disposable database. Apply the committed migrations and run the seed there before `npm run test:integration`. The suite creates uniquely named users and projects, verifies template/user relations, guest media transfer and slug transitions, and ownership checks, then removes its test records. With no test URL configured, the suite reports the database test as skipped.

The schema and initial migration are generated and validated in this workspace. Project records pin a template version so later registry updates do not silently change published pages. The migration has not been applied and the seed has not been run against Neon because no database credentials were provided. Plan prices, currencies, paid QR allowances, and billing intervals remain unconfigured until supplied by the product owner.

## Vercel production deployment

1. Connect the repository to Vercel and keep the standard Next.js build command (`npm run build`). Set `DATABASE_URL` to the Neon pooled runtime URL and `DIRECT_DATABASE_URL` to an unpooled URL for migration jobs. Set the public app URL and Clerk/Cloudinary variables for the deployment environment. Add payment secrets only after selecting and testing an eligible provider.
2. Keep Preview and Production environment variables separate. Use a separate Neon branch and Clerk/Macropay sandbox configuration for Preview. Do not set `PAYMENT_PROVIDER=mock` in Production; the runtime adapter rejects that mode.
3. Before deploying application code that requires new schema fields, back up or create a Neon branch, review the checked-in migration, and run `npm run db:deploy` with the production direct URL from a controlled release job. Do not run `migrate dev`, `db push`, or `migrate reset` against production.
4. Configure the Clerk webhook at `/api/webhooks/clerk` and the Macropay endpoint at `/api/webhooks/macropay` with the event types listed in Payments in development. Confirm signed deliveries in the Macropay dashboard.
5. Deploy the build, then verify the public template routes, editor load, sign-in, dashboard ownership, signed media upload, public publishing, and QR destination. Payment checkout cannot currently be verified or activated.

Vercel does not run database migrations automatically. Keep migration application as a separate deliberate release step. Preview URLs may be used for Clerk test webhooks after registering their exact endpoint URL.

## Security and verification notes

The app sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and a restrictive `Permissions-Policy` through Next.js response headers. Optional Upstash limits QR generation to ten requests per user per ten minutes; if Redis is configured and unavailable, the QR request fails closed. Without Redis configured, database subscription quotas still enforce the hard generation allowance.

Run `npm run test:unit`, `npm run test:integration`, and `npm run test:e2e`. The browser suite checks public template discovery, preview, local guest draft recovery, and baseline security headers. Database integration tests require an isolated migrated `TEST_DATABASE_URL`. Playwright requires Chromium installed once with `npx playwright install chromium`; an existing compatible browser can be selected with `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.
