import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { enforceFeatureRateLimit, FeatureRateLimitError } from "../../lib/redis/feature-rate-limit.ts";

const oldEnv = { ...process.env };
const oldFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = oldFetch;
  for (const key of Object.keys(process.env)) if (!(key in oldEnv)) delete process.env[key];
  Object.assign(process.env, oldEnv);
});

describe("optional feature rate limiting", () => {
  it("does not call Redis when it is not configured", async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    globalThis.fetch = () => { throw new Error("Redis should be skipped"); };
    await assert.doesNotReject(enforceFeatureRateLimit({ feature: "qr-generate", actorKey: "owner", maxRequests: 10, windowSeconds: 600 }));
  });

  it("blocks actions over the configured shared limit", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
    process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
    globalThis.fetch = async () => Response.json({ result: 11 });
    await assert.rejects(enforceFeatureRateLimit({ feature: "qr-generate", actorKey: "owner", maxRequests: 10, windowSeconds: 600 }), FeatureRateLimitError);
  });
});
