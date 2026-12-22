import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAppUrl } from "@/config/environment";
import { getOptionalCurrentUser } from "@/features/users/services/get-optional-current-user";
import { findProjectForUser, transitionProjectPublication } from "@/features/projects/repositories/prisma-projects";
import { guestProjectCookieName } from "@/features/projects/services/guest-draft-capability";
import { resolveProjectAccess } from "@/features/projects/services/project-access";
import { createProjectSlug } from "@/features/projects/services/project-slug";

type Context = RouteContext<"/api/publish/[projectId]">;

export async function POST(_request: Request, context: Context) {
  try {
    const user = await getOptionalCurrentUser();
    if (!user) return NextResponse.json({ error: "Sign in to publish this website." }, { status: 401 });
    const { projectId } = await context.params;
    const token = (await cookies()).get(guestProjectCookieName(projectId))?.value;
    const { project } = await resolveProjectAccess({ projectId, userId: user.id, guestToken: token });
    if (project.status === "PUBLISHED" && project.slug) {
      return NextResponse.json({ data: { slug: project.slug, url: `${getAppUrl()}/p/${project.slug}` } });
    }
    let published = null;
    for (let attempt = 0; attempt < 3 && !published; attempt += 1) {
      try {
        published = await transitionProjectPublication({
          projectId,
          userId: user.id,
          slug: project.slug ?? createProjectSlug(project.title),
          publish: true,
        });
      } catch (error) {
        if (!(error && typeof error === "object" && "code" in error && error.code === "P2002")) throw error;
      }
    }
    if (!published) {
      const latest = await findProjectForUser(projectId, user.id);
      if (latest?.status === "PUBLISHED" && latest.slug) published = latest;
    }
    if (!published?.slug) return NextResponse.json({ error: "Could not publish this website." }, { status: 409 });
    return NextResponse.json({ data: { slug: published.slug, url: `${getAppUrl()}/p/${published.slug}` } });
  } catch {
    return NextResponse.json({ error: "Project not found or could not be published." }, { status: 404 });
  }
}
