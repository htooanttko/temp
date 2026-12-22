# Implementation checklist

Status is updated as work is completed. A checked item means the implementation exists; it does not imply external credentials are configured in every environment.

## Phase 1 — Foundation

- [x] Inspect repository and installed Next.js version/documentation.
- [x] Record architecture, module dependencies, and initial data design decisions.
- [x] Retain existing Next.js App Router, strict TypeScript, and Tailwind 4 setup.
- [x] Add a TypeScript check command.
- [x] Add environment validation and service-specific configuration.
- [x] Complete installation and deployment README.
- [x] Run type checking, linting, and production build.

## Phase 2 — Database and authentication

- [x] Design the Prisma relational schema with ownership relations, statuses, indexes, and idempotency keys.
- [x] Generate and validate the initial Prisma migration from the Prisma schema.
- [x] Add isolated-database integration tests for project relations, ownership, and Clerk webhook idempotency.
- [ ] Apply the migration and seed to a development Neon branch, then run database integration tests (requires database credentials).
- [x] Add idempotent initial template/plan seed code and Neon pooled/direct setup guidance.
- [x] Add Clerk SDK surfaces, Next.js 16 proxy, server-derived user synchronization, and signed idempotent webhook handling.
- [x] Keep public routes usable when Clerk is unconfigured and make auth pages report that state clearly.
- [x] Add testable server-side user identity synchronization and a project owner guard with matching/mismatch tests.
- [x] Wire project ownership checks into project APIs and derive identities from Clerk sessions or guest capability cookies.
- [ ] Add credentials/configuration and finish protected resource ownership checks alongside feature services.

## Phase 3 — Template system

- [x] Implement versioned template registry and schemas.
- [x] Implement Gift and Apology templates and previews.
- [x] Implement published project renderer.

## Phase 4 — Editor

- [x] Implement template-driven content, sticker, media-reference, and appearance editing.
- [x] Add live preview, responsive preview modes, undo/redo, browser autosave, and draft recovery.

## Phase 5 — Projects and publishing

- [x] Implement guest/authenticated draft lifecycle and safe draft claiming.
- [x] Implement project management and stable-slug publishing/unpublishing.

## Phase 6 — Media

- [x] Implement signed Cloudinary image/audio uploads, ownership, metadata, and cleanup.

## Phase 7 — Subscriptions and payments

- [x] Add database-backed plan eligibility, subscription reads, checkout, and cancellation services.
- [x] Add provider abstraction and development-only mock checkout.
- [x] Implement Macropay checkout, server-side resource verification, Standard Webhooks verification, customer portal plan management, cancellation, recurring payment and subscription lifecycle mapping.
- [x] Add provider signature, plan eligibility, and payment integration tests.
- [x] Add checkout return pages that do not treat a frontend redirect as proof of payment.
- [ ] Configure Macropay products/prices/allowances and verify sandbox checkout/webhooks against a merchant sandbox and isolated migrated database.

## Phase 8 — QR codes

- [x] Implement QR design, generation, PNG/SVG download, copy/share, retrieval, and disable actions.
- [x] Enforce allowance transactionally on the server and retain usage when a QR is disabled.
- [x] Add an additive migration for subscription usage counters and one QR per user/project.
- [x] Add design validation and isolated database concurrency/idempotency tests.
- [ ] Apply the QR migration and run the concurrency integration test against an isolated migrated database.

## Phase 9 — Dashboard

- [x] Implement a protected overview with database-backed project, publication, QR, plan, and recent-project data.
- [x] Add website management actions, pagination, and links to editor, published site, and QR management.
- [x] Integrate QR retrieval/download controls, subscription checkout/cancellation/payment history, and usage history.
- [x] Add Clerk account settings UI and protected dashboard navigation.
- [x] Add isolated database coverage for dashboard counts and usage history plus unit tests for quota presentation.
- [ ] Verify account dashboard reads and actions against a configured Clerk account and migrated test database.

## Phase 10 — Verification and deployment

- [x] Add unit, isolated database integration, and Playwright end-to-end tests for implemented flows.
- [x] Run security review, add baseline response headers, and optional QR action rate limiting.
- [x] Run type checking, lint, unit tests, Prisma validation, and production build.
- [x] Document Vercel deployment and deliberate production migration steps.
- [ ] Run browser tests and database integration tests in a configured deployment-like environment.

## Current phase report

Phase 1 is complete. Phase 2 database integration remains pending because database credentials or a local PostgreSQL server are unavailable. Phase 2 code includes the Prisma schema/migration, lazy singleton, Clerk synchronization, verified idempotent webhook processing, and ownership service. Phase 3 is complete with a versioned Gift/Apology template registry, marketplace and preview routes, and public `/p/[slug]` rendering. Phase 4 is complete with template-driven editing, stickers, theme/media references, responsive preview, undo/redo, and browser recovery. Phase 5 code is implemented: authenticated and guest project APIs, hash-only seven-day guest capabilities, conditional guest claiming, ownership-checked editing/archival, debounced editor persistence, authenticated publishing/unpublishing, and stable public slugs. Phase 6 code is implemented: direct signed Cloudinary uploads, project-scoped image/audio validation, server verification of Cloudinary signatures and Admin API metadata, project media listing/reuse/deletion, active-project reference protection, optional Upstash rate limiting, guest media ownership, and transactional transfer during draft claim. Phase 7 includes provider-independent plan/subscription services and development-only mock payment. Macropay checkout uses configured product IDs and server credentials; webhook signatures, customer, subscription, order amount/currency/interval/owner are validated; paid orders activate/renew and reset quota only on a paid period advance; failure, cancellation, revocation, and duplicate events are handled. A new additive plan product ID migration is included. Unit tests cover Macropay signature, checkout request, environment validation, and mock events; database lifecycle tests cover paid activation, renewal, failure, cancellation, expiration/revocation, and duplicate delivery but require TEST_DATABASE_URL. Phase 8 code includes high-contrast QR design validation, authenticated QR routes, one-QR-per-project idempotency, transactional per-period quota counters and usage records, QR management UI, and PNG/SVG export. Phase 9 includes protected dashboard overview, website controls and pagination, QR management, subscription and payment history, usage history, and Clerk account settings. Phase 10 implementation includes browser tests, shared QR action limiting, response headers, and Vercel documentation. Database migrations and sandbox merchant checkout/webhook verification remain outstanding.
