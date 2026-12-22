import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getOptionalCurrentUser } from "@/features/users/services/get-optional-current-user";
import { createProjectRecord, findActiveTemplateBySlug, listProjectsForUser } from "@/features/projects/repositories/prisma-projects";
import { createProjectInputSchema, parseProjectDocument, ProjectTemplateUnavailableError } from "@/features/projects/schemas/project";
import { createGuestDraftCapability, guestProjectCookieName } from "@/features/projects/services/guest-draft-capability";
import { toProjectView } from "@/features/projects/services/project-view";

export async function GET(request: Request) {
  try {
    const user = await getOptionalCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const url = new URL(request.url);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 20) || 20, 1), 50);
    const cursor = url.searchParams.get("cursor") || undefined;
    const rows = await listProjectsForUser({ userId: user.id, limit, cursor });
    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit).map(toProjectView);
    return NextResponse.json({ data: items, nextCursor: hasMore ? items.at(-1)?.id ?? null : null });
  } catch {
    return NextResponse.json({ error: "Could not load projects." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = createProjectInputSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid project data.", details: parsed.error.flatten() }, { status: 400 });
    const data = parsed.data;
    const document = parseProjectDocument(data.templateSlug, data.templateVersion, data);
    const template = await findActiveTemplateBySlug(data.templateSlug);
    if (!template || template.version !== data.templateVersion) {
      return NextResponse.json({ error: "The selected template version is unavailable." }, { status: 422 });
    }
    const user = await getOptionalCurrentUser();
    const capability = user ? null : createGuestDraftCapability();
    const project = await createProjectRecord({
      userId: user?.id ?? null,
      templateId: template.id,
      templateVersion: data.templateVersion,
      title: data.title,
      content: document.content,
      theme: document.theme,
      settings: document.settings,
      ...(capability ? { guestTokenHash: capability.tokenHash, guestExpiresAt: capability.expiresAt } : {}),
    });
    const response = NextResponse.json({ data: toProjectView(project) }, { status: 201 });
    if (capability) {
      const jar = await cookies();
      jar.set(guestProjectCookieName(project.id), capability.token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        expires: capability.expiresAt,
      });
    }
    return response;
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    if (error instanceof ProjectTemplateUnavailableError) return NextResponse.json({ error: error.message }, { status: 422 });
    if (error instanceof Error && error.name === "ZodError") return NextResponse.json({ error: "Project content does not match its template." }, { status: 422 });
    return NextResponse.json({ error: "Could not create project." }, { status: 503 });
  }
}
