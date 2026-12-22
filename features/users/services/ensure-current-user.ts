import { auth, currentUser } from "@clerk/nextjs/server";
import { syncCurrentUser } from "@/features/users/services/sync-current-user";
import { getPrismaClient } from "@/lib/prisma/client";

export class AuthenticationRequiredError extends Error {
  constructor() {
    super("Authentication is required.");
    this.name = "AuthenticationRequiredError";
  }
}

export async function ensureCurrentUser() {
  const session = await auth();
  if (!session.userId) throw new AuthenticationRequiredError();

  const clerkUser = await currentUser();
  if (!clerkUser || clerkUser.id !== session.userId) {
    throw new AuthenticationRequiredError();
  }

  const prisma = getPrismaClient();
  return syncCurrentUser(session.userId, clerkUser, {
    upsertByClerkId: (user) =>
      prisma.user.upsert({
        where: { clerkId: user.clerkId },
        update: {
          ...(user.email ? { email: user.email } : {}),
          name: user.name,
          avatar: user.avatar,
          status: "ACTIVE",
          deletedAt: null,
        },
        create: user,
      }),
  });
}
