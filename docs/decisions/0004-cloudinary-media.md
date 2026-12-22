# Decision 0004: Cloudinary media uploads

## Status

Accepted for Phase 6.

## Decisions

- Browser uploads are direct to Cloudinary. A server Route Handler signs a short-lived ticket with a random project-scoped public ID, a fixed resource type, an allowed-format list, and `overwrite=false` after it verifies the caller's project ownership/capability and the declared file type and size.
- Audio uses Cloudinary's `video` resource type. The server verifies Cloudinary's signed upload response and retrieves authoritative metadata using the authenticated Admin API before persisting a `MediaAsset` record.
- Guest assets store the same hash-only guest capability and expiry as their project. Claiming a project transfers matching media rows transactionally with the project claim.
- Upload limits default to 10 MiB for image files and 25 MiB for audio. MIME allowlists exclude SVG and arbitrary raw/executable files. Cloudinary `allowed_formats` is signed, and actual metadata is checked before the DB record is accepted.
- Optional Upstash REST rate limiting caps signature issuance at 20 per owner in ten minutes. If Redis is not configured, core uploads still work. If configured but unavailable, signature issuance fails closed.
- The Cloudinary API base URL defaults to the global endpoint and accepts only official global, EU, or AP endpoint hosts for account region compatibility.
- Deletion first checks that an asset is not referenced by any active project content, theme, or settings. Cloudinary deletion happens before the metadata row is removed. Invalid files and database-failed completions trigger best-effort Cloudinary destruction.

## Consequences

- Media bytes never pass through the Next.js server or PostgreSQL. The database holds only ownership, Cloudinary references, and verified metadata.
- Cloudinary configuration is optional for the rest of the app and required only when media routes are used.
- Assets uploaded to Cloudinary but abandoned before the client calls the completion endpoint may need periodic reconciliation in a later operations phase. Invalid and failed completion paths attempt immediate cleanup.

## Migration

`MediaAsset.userId` becomes nullable and guest ownership hash/expiry columns plus an index are added. Existing media records retain their user ownership. This is additive and does not remove or rewrite stored data.
