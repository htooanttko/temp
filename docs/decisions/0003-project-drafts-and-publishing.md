# Decision 0003: Project drafts and publishing

## Status

Accepted for Phase 5.

## Decisions

- Guest drafts are database-backed for seven days. The server generates a random 256-bit capability, stores only its SHA-256 hash, and sends the raw capability in a project-specific, HTTP-only, SameSite=Lax cookie scoped to `/`.
- After Clerk authentication, a draft can be claimed only with an atomic conditional update matching its unclaimed state, capability hash, unexpired lifetime, and DRAFT status. The claim clears the capability fields and assigns the verified database user ID.
- Draft content, theme, and sticker settings are validated against the registry version pinned on the project before every create or update.
- Publishing is a separate authenticated action. The first successful publish assigns a readable slug with a random suffix. Later edits, unpublishing, and republishing retain that slug.
- Project deletion is a soft deletion: status becomes ARCHIVED and `deletedAt` is set. It does not delete project media or other records.

## Consequences

- The editor keeps browser recovery as a fallback but saves projects through the project API after a server project exists.
- Public rendering reads only PUBLISHED, non-deleted projects. Sticker configuration is validated and rendered as a non-interactive overlay.
- The database remains required for server-backed drafts and publishing. No credential-free mock persistence is used.

## Follow-up

- Apply migrations and run project integration tests against an isolated Neon/test database.
- Add media ownership and cleanup rules in Phase 6. Add subscription checks to QR generation in Phases 7 and 8.
