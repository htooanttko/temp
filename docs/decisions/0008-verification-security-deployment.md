# 0008 — Verification, baseline security, and deployment

## Decision

Use Playwright for public browser journeys, add baseline response headers and optional shared QR action limiting, and keep production database migrations as an explicit release operation outside the Vercel build.

## Reasons

Public template/editor journeys can be exercised without third-party credentials. Authenticated checkout, media, and database state need configured external services and isolated fixtures, so those remain integration/deployment checks rather than simulated browser success.

The app can safely deny framing and MIME sniffing, reduce referrer details, and disable unused browser capabilities without locking the product into a content security policy that conflicts with Clerk or Cloudinary hosts. QR generation receives an optional shared Upstash limit; the database QR allowance remains authoritative.

Vercel build and runtime should not mutate production schema. A reviewed migration deployment step makes schema changes visible and recoverable.

## Consequences

- Browser tests require Chromium installed locally or in CI.
- Database integration tests still require an isolated migrated `TEST_DATABASE_URL`.
- CSP, HSTS, real account/payment testing, and provider eligibility remain deployment-specific work.
- No database migration was added in this phase.
