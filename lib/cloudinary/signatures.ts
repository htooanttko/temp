import { createHash, timingSafeEqual } from "node:crypto";

export function signCloudinaryParameters(parameters: Record<string, string | number | boolean>, apiSecret: string): string {
  const serialized = Object.entries(parameters)
    .filter(([, value]) => value !== "" && value !== null && value !== undefined)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${String(value)}`)
    .join("&");
  return createHash("sha1").update(`${serialized}${apiSecret}`).digest("hex");
}

export function verifyCloudinaryUploadResponse(input: {
  publicId: string;
  version: number;
  signature: string;
  apiSecret: string;
}): boolean {
  if (!/^\d{1,20}$/.test(String(input.version)) || !/^[a-f\d]{40}$/i.test(input.signature)) return false;
  const expected = createHash("sha1")
    .update(`public_id=${input.publicId}&version=${input.version}${input.apiSecret}`)
    .digest();
  const actual = Buffer.from(input.signature, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function cloudinaryAdminAuthorization(apiKey: string, apiSecret: string): string {
  return `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`;
}
