import { z } from "zod";

export const mediaKindSchema = z.enum(["image", "audio"]);
export const projectIdSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);

export const mediaSignatureInputSchema = z.object({
  projectId: projectIdSchema,
  kind: mediaKindSchema,
  mimeType: z.string().min(1).max(120),
  fileSize: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
}).strict();

export const completeMediaUploadSchema = z.object({
  projectId: projectIdSchema,
  kind: mediaKindSchema,
  publicId: z.string().min(1).max(180).regex(/^mrantt_[A-Za-z0-9_-]+_[a-f\d]{32}$/),
  version: z.number().int().positive(),
  signature: z.string().regex(/^[a-f\d]{40}$/i),
}).strict();

export const mediaIdSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);
