export type PaymentProviderName = "macropay" | "mock";

export class EnvironmentConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvironmentConfigurationError";
  }
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new EnvironmentConfigurationError(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optional(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value || undefined;
}

function url(name: string, value: string): string {
  try {
    return new URL(value).toString().replace(/\/$/, "");
  } catch {
    throw new EnvironmentConfigurationError(`${name} must be a valid absolute URL`);
  }
}

/** Read and validate the app URL at a service boundary, not during module import. */
export function getAppUrl(): string {
  const value = optional("NEXT_PUBLIC_APP_URL") ?? "http://localhost:3000";
  return url("NEXT_PUBLIC_APP_URL", value);
}

/** Resolve database configuration only in code paths that actually use Prisma. */
export function getDatabaseUrl(): string {
  return required("DATABASE_URL");
}

export function getDirectDatabaseUrl(): string {
  return required("DIRECT_DATABASE_URL");
}

export function getMacropayApiBaseUrl(): string {
  const value = optional("MACROPAY_API_BASE_URL") ?? "https://api.macropay.ai";
  const normalized = url("MACROPAY_API_BASE_URL", value);
  if (normalized !== "https://api.macropay.ai" && normalized !== "https://sandbox-api.macropay.ai") {
    throw new EnvironmentConfigurationError("MACROPAY_API_BASE_URL must be an official Macropay production or sandbox API URL.");
  }
  return normalized;
}

/** Select a configured payment adapter. Mock mode is explicitly development-only. */
export function getPaymentProviderName(): PaymentProviderName {
  const provider = optional("PAYMENT_PROVIDER") ?? "macropay";
  if (provider !== "macropay" && provider !== "mock") {
    throw new EnvironmentConfigurationError("PAYMENT_PROVIDER must be macropay or mock");
  }
  if (provider === "mock" && process.env.NODE_ENV === "production") {
    throw new EnvironmentConfigurationError("The mock payment provider cannot run in production");
  }
  return provider;
}

/** Require a server-only provider secret at the point the integration is invoked. */
export function getServerSecret(name: "CLERK_SECRET_KEY" | "CLERK_WEBHOOK_SECRET" | "CLOUDINARY_API_SECRET" | "MACROPAY_ACCESS_TOKEN" | "MACROPAY_WEBHOOK_SECRET" | "MOCK_PAYMENT_SECRET"): string {
  return required(name);
}

export function getClerkPublishableKey(): string {
  return required("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY");
}

export function getCloudinaryConfig() {
  const cloudName = required("CLOUDINARY_CLOUD_NAME");
  const apiKey = required("CLOUDINARY_API_KEY");
  const apiSecret = required("CLOUDINARY_API_SECRET");
  const apiBaseUrl = optional("CLOUDINARY_API_BASE_URL") ?? "https://api.cloudinary.com";
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(cloudName)) {
    throw new EnvironmentConfigurationError("CLOUDINARY_CLOUD_NAME has an invalid format");
  }
  const normalizedApiBaseUrl = url("CLOUDINARY_API_BASE_URL", apiBaseUrl);
  if (!["https://api.cloudinary.com", "https://api-eu.cloudinary.com", "https://api-ap.cloudinary.com"].includes(normalizedApiBaseUrl)) {
    throw new EnvironmentConfigurationError("CLOUDINARY_API_BASE_URL must be an official Cloudinary API endpoint.");
  }
  return { cloudName, apiKey, apiSecret, apiBaseUrl: normalizedApiBaseUrl };
}

export function getOptionalRedisRestConfig(): { url: string; token: string } | null {
  const redisUrl = optional("UPSTASH_REDIS_REST_URL");
  const token = optional("UPSTASH_REDIS_REST_TOKEN");
  if (!redisUrl && !token) return null;
  if (!redisUrl || !token) throw new EnvironmentConfigurationError("Both Upstash REST URL and token must be configured together.");
  return { url: url("UPSTASH_REDIS_REST_URL", redisUrl), token };
}

/** Keep public pages usable while Clerk keys are absent in local development. */
export function isClerkConfigured(): boolean {
  return Boolean(
    optional("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY") && optional("CLERK_SECRET_KEY"),
  );
}
