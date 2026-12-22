import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/prisma/client";

export function listQrCodesForUser(userId: string, input: { limit: number; cursor?: string }) {
  return getPrismaClient().qRCode.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: input.limit + 1,
    ...(input.cursor ? { skip: 1, cursor: { id: input.cursor } } : {}),
    include: { project: { select: { title: true, slug: true, status: true } } },
  });
}

export function findQrCodeForUser(userId: string, qrId: string) {
  return getPrismaClient().qRCode.findFirst({
    where: { id: qrId, userId },
    include: { project: { select: { title: true, slug: true, status: true } } },
  });
}

export async function disableQrCodeForUser(prisma: PrismaClient, userId: string, qrId: string) {
  const result = await prisma.qRCode.updateMany({ where: { id: qrId, userId, status: "ACTIVE" }, data: { status: "DISABLED" } });
  return result.count === 1;
}
