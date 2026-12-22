import { createHash } from "node:crypto";
import { getOptionalRedisRestConfig } from "@/config/environment";

const WINDOW_SECONDS = 10 * 60;
const MAX_SIGNATURES_PER_WINDOW = 20;
const INCREMENT_WITH_EXPIRY = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n";

export class UploadRateLimitError extends Error {
  constructor() {
    super("Too many upload requests. Try again later.");
    this.name = "UploadRateLimitError";
  }
}

/** Optional shared rate limiting. If configured but unavailable, fail closed. */
export async function enforceUploadRateLimit(actorKey: string): Promise<void> {
  const config = getOptionalRedisRestConfig();
  if (!config) return;
  const key = `mrantt:upload-signature:${createHash("sha256").update(actorKey).digest("hex")}`;
  const response = await fetch(config.url, {
    method: "POST",
    headers: { authorization: `Bearer ${config.token}`, "content-type": "application/json" },
    body: JSON.stringify(["EVAL", INCREMENT_WITH_EXPIRY, 1, key, WINDOW_SECONDS]),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Upload rate limiter is unavailable.");
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("result" in result) || typeof result.result !== "number") {
    throw new Error("Upload rate limiter returned an invalid response.");
  }
  if (result.result > MAX_SIGNATURES_PER_WINDOW) throw new UploadRateLimitError();
}
