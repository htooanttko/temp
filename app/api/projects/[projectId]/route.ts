import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getOptionalCurrentUser } from "@/features/users/services/get-optional-current-user";
import { archiveOwnedProject, updateOwnedProject } from "@/features/projects/repositories/prisma-projects";
import { updateProjectInputSchema, parseProjectDocument } from "@/features/projects/schemas/project";
import { guestProjectCookieName } from "@/features/projects/services/guest-draft-capability";
import { resolveProjectAccess } from "@/features/projects/services/project-access";
import { toProjectView } from "@/features/projects/services/project-view";

type Context = RouteContext<"/api/projects/[projectId]">;

async function access(projectId: string) {
  const user = await getOptionalCurrentUser();
  const token = (await cookies()).get(guestProjectCookieName(projectId))?.value;
  return resolveProjectAccess({ projectId, userId: user?.id ?? null, guestToken: token });
}

export async function GET(_request: Request, context: Context) {
  try {
    const { projectId } = await context.params;
    const { project } = await access(projectId);
    return NextResponse.json({ data: toProjectView(project) });
  } catch {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const { projectId } = await context.params;
    const owner = await access(projectId);
    const raw: unknown = await request.json();
    const parsed = updateProjectInputSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Invalid project data.", details: parsed.error.flatten() }, { status: 400 });
    const document = parseProjectDocument(owner.project.template.slug, owner.project.templateVersion, parsed.data);
    const updated = await updateOwnedProject({
      projectId,
      userId: owner.userId,
      guestTokenHash: owner.guestTokenHash,
      title: parsed.data.title,
      content: document.content,
      theme: document.theme,
      settings: document.settings,
    });
    if (!updated) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    return NextResponse.json({ data: toProjectView(updated) });
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    if (error instanceof Error && error.name === "ZodError") return NextResponse.json({ error: "Project content does not match its template." }, { status: 422 });
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const { projectId } = await context.params;
    const owner = await access(projectId);
    const deleted = await archiveOwnedProject({ projectId, userId: owner.userId, guestTokenHash: owner.guestTokenHash });
    return deleted ? new Response(null, { status: 204 }) : NextResponse.json({ error: "Project not found." }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }
}
