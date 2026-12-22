import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { findPublishedProjectBySlug } from "@/features/projects/repositories/prisma-published-projects";
import { getTemplateBySlug, getTemplateRenderData } from "@/templates/registry";
import { projectSettingsSchema } from "@/features/projects/schemas/project";

export default function PublishedProjectPage({ params }: PageProps<"/p/[slug]">) {
  return (
    <Suspense fallback={<main className="p-8 text-center">Loading website…</main>}>
      <PublishedProject params={params} />
    </Suspense>
  );
}

async function PublishedProject({ params }: { params: PageProps<"/p/[slug]">["params"] }) {
  await connection();
  const { slug } = await params;
  const project = await findPublishedProjectBySlug(slug);
  if (!project) notFound();

  const template = getTemplateBySlug(project.template.slug, project.templateVersion);
  if (!template) notFound();

  const { content, theme } = getTemplateRenderData(template, project.content, project.theme);
  const settings = projectSettingsSchema.safeParse(project.settings);
  const Published = template.Published;
  return (
    <div className="relative">
      <Published content={content} theme={theme} />
      {settings.success ? settings.data.stickers.map((sticker, layer) => (
        <span aria-label={sticker.label} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" key={sticker.id} role="img" style={{ left: `${sticker.x}%`, top: `${sticker.y}%`, fontSize: `${sticker.size}px`, transform: `translate(-50%, -50%) rotate(${sticker.rotation}deg)`, zIndex: layer + 2 }}>{sticker.emoji}</span>
      )) : null}
    </div>
  );
}
