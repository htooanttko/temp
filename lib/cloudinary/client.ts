import { z } from "zod";
import { getCloudinaryConfig } from "@/config/environment";
import { cloudinaryAdminAuthorization, signCloudinaryParameters } from "@/lib/cloudinary/signatures";

const adminResourceSchema = z.object({
  public_id: z.string(),
  secure_url: z.string().url(),
  resource_type: z.enum(["image", "video"]),
  format: z.string().min(1).max(20),
  bytes: z.number().int().positive(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  duration: z.number().positive().nullable().optional(),
}).passthrough();

export type VerifiedCloudinaryAsset = z.infer<typeof adminResourceSchema>;

export async function findCloudinaryAsset(publicId: string, resourceType: "image" | "video"): Promise<VerifiedCloudinaryAsset | null> {
  const { cloudName, apiKey, apiSecret, apiBaseUrl } = getCloudinaryConfig();
  const url = `${apiBaseUrl}/v1_1/${cloudName}/resources/${resourceType}/upload/${encodeURIComponent(publicId)}`;
  const response = await fetch(url, {
    headers: { authorization: cloudinaryAdminAuthorization(apiKey, apiSecret) },
    cache: "no-store",
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Cloudinary asset verification failed.");
  const parsed = adminResourceSchema.safeParse(await response.json());
  if (!parsed.success || parsed.data.public_id !== publicId || parsed.data.resource_type !== resourceType) {
    throw new Error("Cloudinary returned invalid asset metadata.");
  }
  if (!parsed.data.secure_url.startsWith(`https://res.cloudinary.com/${cloudName}/`)) {
    throw new Error("Cloudinary returned an unexpected asset URL.");
  }
  return parsed.data;
}

export async function destroyCloudinaryAsset(publicId: string, resourceType: "image" | "video"): Promise<void> {
  const { cloudName, apiKey, apiSecret, apiBaseUrl } = getCloudinaryConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const parameters = { invalidate: true, public_id: publicId, timestamp };
  const body = new URLSearchParams({
    api_key: apiKey,
    public_id: publicId,
    timestamp: String(timestamp),
    invalidate: "true",
    signature: signCloudinaryParameters(parameters, apiSecret),
  });
  const response = await fetch(`${apiBaseUrl}/v1_1/${cloudName}/${resourceType}/destroy`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Cloudinary deletion failed.");
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== "object" || !("result" in payload) || !["ok", "not found"].includes(String(payload.result))) {
    throw new Error("Cloudinary deletion could not be confirmed.");
  }
}
