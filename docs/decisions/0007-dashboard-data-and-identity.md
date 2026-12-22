# 0007 — Dashboard data and account identity

## Decision

Build the dashboard as protected App Router pages that compose feature services and existing APIs. Store no new dashboard-specific copies of project, subscription, QR, or usage state.

## Reasons

The project, QR, and subscription features already own their business operations. A dashboard repository aggregates scoped counts and usage records for overview pages, while client controls call the existing endpoints. Every private query uses the database user ID derived from the verified Clerk session.

Clerk remains authoritative for profile fields and authentication methods. The settings page embeds Clerk's account management UI instead of adding a second editable profile store in PostgreSQL.

## Consequences

- Dashboard activity reflects the same persisted records as the underlying feature pages.
- Website and QR list screens support the pagination already exposed by the APIs.
- Dashboard integration requires a configured Clerk session and migrated database; no credentials are included in source control.
- No database migration was needed for this phase.
