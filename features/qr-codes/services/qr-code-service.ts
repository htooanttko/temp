import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getAppUrl } from "@/config/environment";
import { getPrismaClient } from "@/lib/prisma/client";
import { disableQrCodeForUser as disableRecordForUser, findQrCodeForUser, listQrCodesForUser } from "@/features/qr-codes/repositories/prisma-qr-codes";
import type { z } from "zod";
import type { qrDesignSchema } from "@/features/qr-codes/schemas/qr";

export type QrDesign = z.infer<typeof qrDesignSchema>;

export class QrProjectUnavailableError extends Error {}
export class QrSubscriptionRequiredError extends Error {}
export class QrAllowanceExceededError extends Error {}

export async function generateQrCode(input: { userId: string; projectId: string; design: QrDesign }) {
  return generateQrCodeWithClient(getPrismaClient(), input);
}

export async function generateQrCodeWithClient(prisma: PrismaClient, input: { userId: string; projectId: string; design: QrDesign }) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await generateQrCodeAttempt(prisma, input);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt < 2) continue;
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const existing = await prisma.qRCode.findUnique({ where: { userId_projectId: { userId: input.userId, projectId: input.projectId } } });
        if (existing) return { qrCode: existing, created: false };
      }
      throw error;
    }
  }
  throw new Error("QR generation could not be completed after a transaction conflict.");
}

async function generateQrCodeAttempt(prisma: PrismaClient, input: { userId: string; projectId: string; design: QrDesign }) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.qRCode.findUnique({ where: { userId_projectId: { userId: input.userId, projectId: input.projectId } } });
    if (existing) return { qrCode: existing, created: false };

    const project = await tx.project.findFirst({
      where: { id: input.projectId, userId: input.userId, status: "PUBLISHED", deletedAt: null, slug: { not: null } },
      select: { id: true, slug: true },
    });
    if (!project?.slug) throw new QrProjectUnavailableError("Publish this website before generating a QR code.");

    const subscription = await tx.subscription.findFirst({
      where: { userId: input.userId, status: "ACTIVE" },
      orderBy: { updatedAt: "desc" },
      include: { plan: true },
    });
    if (!subscription || !subscription.currentPeriodEnd || subscription.currentPeriodEnd <= new Date() || !subscription.plan.isActive || subscription.plan.qrLimit === null) {
      throw new QrSubscriptionRequiredError("An active subscription with a configured QR allowance is required.");
    }
    const limit = subscription.plan.qrLimit;
    const consumed = await tx.subscription.updateMany({
      where: { id: subscription.id, userId: input.userId, status: "ACTIVE", currentPeriodEnd: { gt: new Date() }, qrUsed: { lt: limit } },
      data: { qrUsed: { increment: 1 } },
    });
    if (consumed.count !== 1) throw new QrAllowanceExceededError("Your QR allowance is used. Upgrade your plan or wait for renewal.");

    const destinationUrl = `${getAppUrl()}/p/${project.slug}`;
    const qrCode = await tx.qRCode.create({
      data: {
        userId: input.userId,
        projectId: project.id,
        code: randomUUID(),
        destinationUrl,
        designConfiguration: input.design,
      },
    });
    await tx.usageRecord.create({
      data: { userId: input.userId, subscriptionId: subscription.id, usageType: "QR_GENERATED", quantity: 1, referenceId: qrCode.id },
    });
    return { qrCode, created: true };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function getQrDashboardData(userId: string, input: { limit: number; cursor?: string }) {
  const prisma = getPrismaClient();
  const [rows, subscription] = await Promise.all([
    listQrCodesForUser(userId, input),
    prisma.subscription.findFirst({
      where: { userId, status: { in: ["ACTIVE", "PAST_DUE", "UNPAID", "INCOMPLETE"] } },
      orderBy: { updatedAt: "desc" },
      include: { plan: { select: { name: true, qrLimit: true } } },
    }),
  ]);
  const hasMore = rows.length > input.limit;
  const items = rows.slice(0, input.limit);
  return {
    items,
    nextCursor: hasMore ? items.at(-1)?.id ?? null : null,
    usage: { planName: subscription?.plan.name ?? null, limit: subscription?.plan.qrLimit ?? 0, used: subscription?.qrUsed ?? 0, status: subscription?.status ?? null },
  };
}

export function getQrCode(userId: string, qrId: string) {
  return findQrCodeForUser(userId, qrId);
}

export async function disableQrCode(userId: string, qrId: string) {
  return disableRecordForUser(getPrismaClient(), userId, qrId);
}
