# 0006 — QR generation and quota enforcement

## Decision

Store one QR record for each user-owned published project and use an atomic counter on the active subscription for the current billing period. Generate PNG/SVG output in the browser from the stored destination URL and design settings.

## Reasons

Counting usage records alone inside a transaction can allow concurrent requests to observe the same remaining allowance. `Subscription.qrUsed` supports an atomic conditional increment (`qrUsed < qrLimit`) while the transaction writes the QR record and durable usage record. Serializable isolation protects the read/check/insert lifecycle; serialization conflicts are retried. A unique user/project index makes duplicate requests idempotent.

Each verified provider subscription event that advances the billing period resets the counter. Disabling a QR does not refund quota. Downloading or sharing an existing QR does not call generation and cannot affect usage.

Disabling a QR prevents further export from the dashboard but cannot revoke an image already saved elsewhere; the code points directly to the stable published URL.

The `qrcode` library runs in the browser to create PNG and SVG files without storing binary files in the relational database or creating another storage dependency. Color customization is restricted to hex foreground/background values and requires at least a 4.5:1 luminance contrast ratio.

## Consequences

- A project cannot consume more than one QR record across its lifetime, including after disabling its QR.
- Allowance is per subscription billing period. A verified provider period-advance event is required to reset it.
- The additive migration must be applied before deploying code that selects `qrUsed` or relies on the unique QR index.
- Database concurrency behavior still needs to be verified with the isolated integration database.
