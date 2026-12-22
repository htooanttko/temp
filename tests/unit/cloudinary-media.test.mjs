import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getUploadPolicy } from "../../config/uploads.ts";
import { getCloudinaryConfig } from "../../config/environment.ts";
import { signCloudinaryParameters, verifyCloudinaryUploadResponse } from "../../lib/cloudinary/signatures.ts";
import { enforceUploadRateLimit, UploadRateLimitError } from "../../lib/redis/upload-rate-limit.ts";

describe("Cloudinary media validation and signatures", () => {
  it("uses the documented sorted upload signature format", () => {
    assert.equal(
      signCloudinaryParameters({ timestamp: 1315060510 }, "abcd"),
      "a21ad0f63beb4de2e5575204b79ab90bffb02c10",
    );
    assert.equal(
      signCloudinaryParameters({ timestamp: 1315060510, public_id: "sample_image", eager: "w_400,h_300,c_pad|w_260,h_200,c_crop" }, "abcd"),
      "bfd09f95f331f558cbd1320e67aa8d488770583e",
    );
  });

  it("verifies upload response public ID and version signatures", () => {
    assert.equal(verifyCloudinaryUploadResponse({ publicId: "sample", version: 1315060510, signature: "912d90b6fe28aa6820cf928bc440a65a0f36e002", apiSecret: "abcd" }), true);
    assert.equal(verifyCloudinaryUploadResponse({ publicId: "other", version: 1315060510, signature: "912d90b6fe28aa6820cf928bc440a65a0f36e002", apiSecret: "abcd" }), false);
    assert.equal(verifyCloudinaryUploadResponse({ publicId: "sample", version: -1, signature: "bad", apiSecret: "abcd" }), false);
  });

  it("uses separate file type and size limits for images and audio", () => {
    const image = getUploadPolicy("image");
    const audio = getUploadPolicy("audio");
    assert.equal(image.resourceType, "image");
    assert.equal(audio.resourceType, "video");
    assert.ok(image.mimeTypes.includes("image/webp"));
    assert.ok(!image.mimeTypes.includes("image/svg+xml"));
    assert.ok(audio.mimeTypes.includes("audio/mpeg"));
    assert.equal(image.maxBytes, 10 * 1024 * 1024);
    assert.equal(audio.maxBytes, 25 * 1024 * 1024);
  });

  it("accepts only official Cloudinary API base URLs", () => {
    const names = ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET", "CLOUDINARY_API_BASE_URL"];
    const previous = names.map((name) => process.env[name]);
    try {
      process.env.CLOUDINARY_CLOUD_NAME = "example-cloud";
      process.env.CLOUDINARY_API_KEY = "test-key";
      process.env.CLOUDINARY_API_SECRET = "test-secret";
      process.env.CLOUDINARY_API_BASE_URL = "https://api-ap.cloudinary.com";
      assert.equal(getCloudinaryConfig().apiBaseUrl, "https://api-ap.cloudinary.com");
      process.env.CLOUDINARY_API_BASE_URL = "https://attacker.example";
      assert.throws(() => getCloudinaryConfig());
    } finally {
      names.forEach((name, index) => {
        const value = previous[index];
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      });
    }
  });

  it("skips optional rate limiting when Redis is not configured", async () => {
    const oldUrl = process.env.UPSTASH_REDIS_REST_URL;
    const oldToken = process.env.UPSTASH_REDIS_REST_TOKEN;
    const oldFetch = globalThis.fetch;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    globalThis.fetch = () => { throw new Error("fetch should not run without Redis configuration"); };
    try {
      await assert.doesNotReject(enforceUploadRateLimit("owner"));
    } finally {
      globalThis.fetch = oldFetch;
      if (oldUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
      else process.env.UPSTASH_REDIS_REST_URL = oldUrl;
      if (oldToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
      else process.env.UPSTASH_REDIS_REST_TOKEN = oldToken;
    }
  });

  it("blocks upload signatures after the optional Redis limit", async () => {
    const oldUrl = process.env.UPSTASH_REDIS_REST_URL;
    const oldToken = process.env.UPSTASH_REDIS_REST_TOKEN;
    const oldFetch = globalThis.fetch;
    process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
    process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
    globalThis.fetch = async () => Response.json({ result: 21 });
    try {
      await assert.rejects(enforceUploadRateLimit("owner"), UploadRateLimitError);
    } finally {
      globalThis.fetch = oldFetch;
      if (oldUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
      else process.env.UPSTASH_REDIS_REST_URL = oldUrl;
      if (oldToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
      else process.env.UPSTASH_REDIS_REST_TOKEN = oldToken;
    }
  });
});
