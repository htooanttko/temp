import type { Prisma } from "@/generated/prisma/client";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/prisma/client";

export function findActiveTemplateBySlug(slug: string) {
  return getPrismaClient().template.findFirst({
    where: { slug, isActive: true },
    select: { id: true, slug: true, version: true },
  });
}

export function createProjectRecord(input: {
  userId: string | null;
  templateId: string;
  templateVersion: number;
  title: string;
  content: Prisma.InputJsonValue;
  theme: Prisma.InputJsonValue;
  settings: Prisma.InputJsonValue;
  guestTokenHash?: string;
  guestExpiresAt?: Date;
}) {
  return getPrismaClient().project.create({
    data: input,
    include: { template: { select: { slug: true } } },
  });
}

export function findProjectForUser(projectId: string, userId: string) {
  return getPrismaClient().project.findFirst({
    where: { id: projectId, userId, deletedAt: null },
    include: { template: { select: { slug: true } } },
  });
}

export function findProjectForGuest(projectId: string, tokenHash: string, now = new Date()) {
  return getPrismaClient().project.findFirst({
    where: {
      id: projectId,
      userId: null,
      guestTokenHash: tokenHash,
      guestExpiresAt: { gt: now },
      status: "DRAFT",
      deletedAt: null,
    },
    include: { template: { select: { slug: true } } },
  });
}

export async function claimGuestProject(input: {
  projectId: string;
  userId: string;
  tokenHash: string;
  now?: Date;
}): Promise<boolean> {
  return claimGuestProjectWithClient(getPrismaClient(), input);
}

export async function claimGuestProjectWithClient(prisma: PrismaClient, input: {
  projectId: string;
  userId: string;
  tokenHash: string;
  now?: Date;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const result = await tx.project.updateMany({
      where: {
        id: input.projectId,
        userId: null,
        guestTokenHash: input.tokenHash,
        guestExpiresAt: { gt: input.now ?? new Date() },
        status: "DRAFT",
        deletedAt: null,
      },
      data: { userId: input.userId, guestTokenHash: null, guestExpiresAt: null },
    });
    if (result.count !== 1) return false;
    await tx.mediaAsset.updateMany({
      where: { projectId: input.projectId, userId: null, guestTokenHash: input.tokenHash },
      data: { userId: input.userId, guestTokenHash: null, guestExpiresAt: null },
    });
    return true;
  });
}

export async function updateOwnedProject(input: {
  projectId: string;
  userId: string | null;
  guestTokenHash: string | null;
  now?: Date;
  title: string;
  content: Prisma.InputJsonValue;
  theme: Prisma.InputJsonValue;
  settings: Prisma.InputJsonValue;
}) {
  const where = input.userId
    ? { id: input.projectId, userId: input.userId, deletedAt: null }
    : {
        id: input.projectId,
        userId: null,
        guestTokenHash: input.guestTokenHash ?? "",
        guestExpiresAt: { gt: input.now ?? new Date() },
        deletedAt: null,
      };
  const result = await getPrismaClient().project.updateMany({
    where,
    data: { title: input.title, content: input.content, theme: input.theme, settings: input.settings },
  });
  if (result.count !== 1) return null;
  return getPrismaClient().project.findUnique({
    where: { id: input.projectId },
    include: { template: { select: { slug: true } } },
  });
}

export async function archiveOwnedProject(input: {
  projectId: string;
  userId: string | null;
  guestTokenHash: string | null;
  now?: Date;
}) {
  const where = input.userId
    ? { id: input.projectId, userId: input.userId, deletedAt: null }
    : {
        id: input.projectId,
        userId: null,
        guestTokenHash: input.guestTokenHash ?? "",
        guestExpiresAt: { gt: input.now ?? new Date() },
        deletedAt: null,
      };
  const result = await getPrismaClient().project.updateMany({
    where,
    data: { status: "ARCHIVED", archivedAt: new Date(), deletedAt: new Date() },
  });
  return result.count === 1;
}

export function listProjectsForUser(input: { userId: string; limit: number; cursor?: string }) {
  return getPrismaClient().project.findMany({
    where: { userId: input.userId, deletedAt: null },
    orderBy: { updatedAt: "desc" },
    take: input.limit + 1,
    ...(input.cursor ? { skip: 1, cursor: { id: input.cursor } } : {}),
    include: { template: { select: { slug: true } } },
  });
}

export async function findActiveProject(projectId: string) {
  return getPrismaClient().project.findFirst({
    where: { id: projectId, deletedAt: null },
    include: { template: { select: { slug: true } } },
  });
}

export async function transitionProjectPublication(input: {
  projectId: string;
  userId: string;
  slug: string;
  publish: boolean;
}) {
  return transitionProjectPublicationWithClient(getPrismaClient(), input);
}

export async function transitionProjectPublicationWithClient(prisma: PrismaClient, input: {
  projectId: string;
  userId: string;
  slug: string;
  publish: boolean;
}) {
  const now = new Date();
  const result = await prisma.project.updateMany({
    where: {
      id: input.projectId,
      userId: input.userId,
      deletedAt: null,
      status: input.publish ? "DRAFT" : "PUBLISHED",
    },
    data: input.publish
      ? { status: "PUBLISHED", slug: input.slug, publishedAt: now, archivedAt: null }
      : { status: "DRAFT" },
  });
  if (result.count !== 1) return null;
  return prisma.project.findUnique({
    where: { id: input.projectId },
    include: { template: { select: { slug: true } } },
  });
}
