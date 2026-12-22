import { Suspense } from "react";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { EditorWorkspace } from "@/features/editor/components/EditorWorkspace";
import { resolveProjectAccess } from "@/features/projects/services/project-access";
import { guestProjectCookieName } from "@/features/projects/services/guest-draft-capability";
import { projectSettingsSchema } from "@/features/projects/schemas/project";
import { getOptionalCurrentUser } from "@/features/users/services/get-optional-current-user";
import { getTemplateBySlug } from "@/templates/registry";

export default function ProjectEditorPage({ params }: PageProps<"/editor/[projectId]">) {
  return <Suspense fallback={<main className="p-8">Loading project…</main>}><ProjectEditor params={params} /></Suspense>;
}

async function ProjectEditor({ params }: { params: PageProps<"/editor/[projectId]">["params"] }) {
  await connection();
  const { projectId } = await params;
  const cookieJar = await cookies();
  const user = await getOptionalCurrentUser();
  let access;
  try {
    access = await resolveProjectAccess({
      projectId,
      userId: user?.id ?? null,
      guestToken: cookieJar.get(guestProjectCookieName(projectId))?.value,
    });
  } catch {
    notFound();
  }
  const project = access.project;
  const template = getTemplateBySlug(project.template.slug, project.templateVersion);
  if (!template) notFound();
  const content = template.contentSchema.safeParse(project.content);
  const theme = template.themeSchema.safeParse(project.theme);
  const settings = projectSettingsSchema.safeParse(project.settings);
  if (!content.success || !theme.success || !settings.success) notFound();
  return (
    <EditorWorkspace
      templateSlug={template.slug}
      projectId={project.id}
      initialStatus={project.status}
      initialSnapshot={{
        templateSlug: template.slug,
        templateVersion: template.version,
        projectTitle: project.title,
        content: content.data,
        theme: theme.data,
        stickers: settings.data.stickers,
      }}
    />
  );
}
