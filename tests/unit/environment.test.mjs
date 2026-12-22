import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  EnvironmentConfigurationError,
  getAppUrl,
  getDatabaseUrl,
  getDirectDatabaseUrl,
  getMacropayApiBaseUrl,
  getPaymentProviderName,
  isClerkConfigured,
} from "../../config/environment.ts";

const previous = { ...process.env };

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in previous)) delete process.env[key];
  }
  Object.assign(process.env, previous);
});

describe("environment configuration", () => {
  it("uses a local URL by default and normalizes configured URLs", () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    assert.equal(getAppUrl(), "http://localhost:3000");
    process.env.NEXT_PUBLIC_APP_URL = "https://example.test/";
    assert.equal(getAppUrl(), "https://example.test");
  });

  it("rejects malformed app URLs", () => {
    process.env.NEXT_PUBLIC_APP_URL = "/relative";
    assert.throws(() => getAppUrl(), EnvironmentConfigurationError);
  });

  it("requires database configuration at the database boundary", () => {
    delete process.env.DATABASE_URL;
    assert.throws(() => getDatabaseUrl(), /DATABASE_URL/);
    process.env.DATABASE_URL = "postgresql://db.example.test/app";
    assert.equal(getDatabaseUrl(), "postgresql://db.example.test/app");
  });

  it("requires the separate direct database URL for migration tooling", () => {
    delete process.env.DIRECT_DATABASE_URL;
    assert.throws(() => getDirectDatabaseUrl(), /DIRECT_DATABASE_URL/);
    process.env.DIRECT_DATABASE_URL = "postgresql://db.example.test/app";
    assert.equal(getDirectDatabaseUrl(), "postgresql://db.example.test/app");
  });

  it("allows only official Macropay production or sandbox API hosts", () => {
    delete process.env.MACROPAY_API_BASE_URL;
    assert.equal(getMacropayApiBaseUrl(), "https://api.macropay.ai");
    process.env.MACROPAY_API_BASE_URL = "https://sandbox-api.macropay.ai";
    assert.equal(getMacropayApiBaseUrl(), "https://sandbox-api.macropay.ai");
    process.env.MACROPAY_API_BASE_URL = "https://attacker.example.test";
    assert.throws(() => getMacropayApiBaseUrl(), /official Macropay/);
  });

  it("allows an explicit mock payment adapter only outside production", () => {
    process.env.PAYMENT_PROVIDER = "mock";
    process.env.NODE_ENV = "development";
    assert.equal(getPaymentProviderName(), "mock");
    process.env.NODE_ENV = "production";
    assert.throws(() => getPaymentProviderName(), /cannot run in production/);
  });

  it("selects Macropay by default and rejects unsupported provider settings", () => {
    delete process.env.PAYMENT_PROVIDER;
    assert.equal(getPaymentProviderName(), "macropay");
    process.env.PAYMENT_PROVIDER = "unsupported";
    assert.throws(() => getPaymentProviderName(), /macropay or mock/);
  });

  it("enables Clerk only when both server and publishable keys are present", () => {
    delete process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
    delete process.env.CLERK_SECRET_KEY;
    assert.equal(isClerkConfigured(), false);
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_example";
    assert.equal(isClerkConfigured(), false);
    process.env.CLERK_SECRET_KEY = "sk_test_example";
    assert.equal(isClerkConfigured(), true);
  });
});
