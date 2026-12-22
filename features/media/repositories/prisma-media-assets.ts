import { getPrismaClient } from "@/lib/prisma/client";

export function createMediaAsset(input: {
  userId: string | null;
  guestTokenHash: string | null;
  guestExpiresAt: Date | null;
  projectId: string;
  publicId: string;
  secureUrl: string;
  resourceType: "IMAGE" | "AUDIO";
  format: string;
  fileSize: bigint;
  width: number | null;
  height: number | null;
  duration: number | null;
}) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const ownership = input.userId
      ? { id: input.projectId, userId: input.userId, deletedAt: null, status: { not: "ARCHIVED" as const } }
      : { id: input.projectId, userId: null, guestTokenHash: input.guestTokenHash ?? "", guestExpiresAt: { gt: new Date() }, deletedAt: null, status: { not: "ARCHIVED" as const } };
    const matched = await tx.project.updateMany({ where: ownership, data: { updatedAt: new Date() } });
    if (matched.count !== 1) throw new Error("Project upload ownership changed before media completion.");
    return tx.mediaAsset.create({ data: input });
  });
}

export function findMediaAssetByPublicId(publicId: string) {
  return getPrismaClient().mediaAsset.findUnique({ where: { publicId } });
}

export function listProjectMedia(input: { projectId: string; userId: string | null; guestTokenHash: string | null; now?: Date }) {
  return getPrismaClient().mediaAsset.findMany({
    where: {
      projectId: input.projectId,
      ...(input.userId
        ? { userId: input.userId }
        : { userId: null, guestTokenHash: input.guestTokenHash ?? "", guestExpiresAt: { gt: input.now ?? new Date() } }),
    },
    orderBy: { createdAt: "desc" },
  });
}

export function findMediaAssetById(id: string) {
  return getPrismaClient().mediaAsset.findUnique({ where: { id } });
}

export function findActiveProjectDocuments(input: { userId: string | null; projectId: string }) {
  return getPrismaClient().project.findMany({
    where: input.userId
      ? { userId: input.userId, deletedAt: null }
      : { id: input.projectId, deletedAt: null },
    select: { id: true, content: true, theme: true, settings: true },
  });
}

export function deleteMediaAssetRecord(id: string) {
  return getPrismaClient().mediaAsset.delete({ where: { id } });
}
