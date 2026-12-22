import { getPrismaClient } from "@/lib/prisma/client";

export function findPublishedProjectBySlug(slug: string) {
  return getPrismaClient().project.findFirst({
    where: { slug, status: "PUBLISHED", deletedAt: null },
    select: {
      title: true,
      content: true,
      theme: true,
      settings: true,
      templateVersion: true,
      template: { select: { slug: true } },
    },
  });
}
