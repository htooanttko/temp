export type MediaKind = "image" | "audio";

const policies = {
  image: {
    resourceType: "image" as const,
    formats: ["jpg", "jpeg", "png", "webp", "avif"] as const,
    mimeTypes: ["image/jpeg", "image/png", "image/webp", "image/avif"] as const,
  },
  audio: {
    resourceType: "video" as const,
    formats: ["mp3", "m4a", "aac", "ogg", "wav", "webm"] as const,
    mimeTypes: ["audio/mpeg", "audio/mp4", "audio/aac", "audio/ogg", "audio/wav", "audio/webm", "audio/x-wav"] as const,
  },
} satisfies Record<MediaKind, { resourceType: "image" | "video"; formats: readonly string[]; mimeTypes: readonly string[] }>;

export function getUploadPolicy(kind: MediaKind) {
  return {
    ...policies[kind],
    maxBytes: readLimit(kind === "image" ? "CLOUDINARY_IMAGE_MAX_BYTES" : "CLOUDINARY_AUDIO_MAX_BYTES", kind === "image" ? 10 * 1024 * 1024 : 25 * 1024 * 1024),
  };
}

function readLimit(name: string, fallback: number): number {
  const value = process.env[name];
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) throw new Error(`${name} must be a positive safe integer.`);
  return parsed;
}

export function parseMediaKind(value: unknown): MediaKind | null {
  return value === "image" || value === "audio" ? value : null;
}
