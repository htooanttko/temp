import { createHash, randomBytes } from "node:crypto";

export const GUEST_DRAFT_TTL_DAYS = 7;

export function createGuestDraftCapability(now = new Date()) {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashGuestDraftCapability(token);
  const expiresAt = new Date(now.getTime() + GUEST_DRAFT_TTL_DAYS * 24 * 60 * 60 * 1000);
  return { token, tokenHash, expiresAt };
}

export function hashGuestDraftCapability(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function guestProjectCookieName(projectId: string): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(projectId)) throw new Error("Invalid project identifier.");
  return `mrantt_guest_${projectId}`;
}
