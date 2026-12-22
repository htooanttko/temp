import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type {
  ClerkWebhookStore,
  ClerkWebhookTransaction,
} from "@/features/users/services/process-clerk-webhook";

export function createPrismaClerkWebhookStore(prisma: PrismaClient): ClerkWebhookStore {
  return {
    transaction: (work) =>
      prisma.$transaction((transaction) =>
        work({
          recordReceived: async (eventId, eventType) => {
            await transaction.webhookEvent.create({
              data: { provider: "clerk", eventId, eventType },
            });
          },
          upsertUser: async (user) => {
            await transaction.user.upsert({
              where: { clerkId: user.clerkId },
              update: {
                email: user.email,
                name: user.name,
                avatar: user.avatar,
                status: "ACTIVE",
                deletedAt: null,
              },
              create: user,
            });
          },
          softDeleteUser: async (clerkId) => {
            await transaction.user.updateMany({
              where: { clerkId },
              data: { status: "DELETED", deletedAt: new Date(), email: null },
            });
          },
          markProcessed: async (eventId) => {
            await transaction.webhookEvent.update({
              where: { provider_eventId: { provider: "clerk", eventId } },
              data: { processingStatus: "PROCESSED", processedAt: new Date() },
            });
          },
        } satisfies ClerkWebhookTransaction),
      ),
    hasEvent: async (eventId) =>
      Boolean(
        await prisma.webhookEvent.findUnique({
          where: { provider_eventId: { provider: "clerk", eventId } },
          select: { id: true },
        }),
      ),
    isUniqueConstraintError: (error) =>
      error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002",
  };
}
