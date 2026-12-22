import { auth } from "@clerk/nextjs/server";
import { isClerkConfigured } from "@/config/environment";
import { ensureCurrentUser } from "@/features/users/services/ensure-current-user";

/** Resolve a verified Clerk user when configured; otherwise keep guest flows available. */
export async function getOptionalCurrentUser() {
  if (!isClerkConfigured()) return null;
  const session = await auth();
  return session.userId ? ensureCurrentUser() : null;
}
