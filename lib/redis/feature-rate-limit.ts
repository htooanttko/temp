import { createHash } from "node:crypto";
import { getOptionalRedisRestConfig } from "@/config/environment";

const INCREMENT_WITH_EXPIRY = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n";

export class FeatureRateLimitError extends Error {
  constructor() {
    super("Too many requests. Try again later.");
    this.name = "FeatureRateLimitError";
  }
}

/** Optional shared action limiter. Configured Redis errors fail closed. */
export async function enforceFeatureRateLimit(input: { feature: string; actorKey: string; maxRequests: number; windowSeconds: number }): Promise<void> {
  const config = getOptionalRedisRestConfig();
  if (!config) return;
  if (!/^[a-z0-9-]{1,40}$/.test(input.feature) || !Number.isSafeInteger(input.maxRequests) || input.maxRequests < 1 || !Number.isSafeInteger(input.windowSeconds) || input.windowSeconds < 1) {
    throw new Error("Invalid rate limiter configuration.");
  }
  const actorHash = createHash("sha256").update(input.actorKey).digest("hex");
  const key = `mrantt:rate:${input.feature}:${actorHash}`;
  const response = await fetch(config.url, {
    method: "POST",
    headers: { authorization: `Bearer ${config.token}`, "content-type": "application/json" },
    body: JSON.stringify(["EVAL", INCREMENT_WITH_EXPIRY, 1, key, input.windowSeconds]),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Rate limiter is unavailable.");
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("result" in result) || typeof result.result !== "number") throw new Error("Rate limiter returned an invalid response.");
  if (result.result > input.maxRequests) throw new FeatureRateLimitError();
}
