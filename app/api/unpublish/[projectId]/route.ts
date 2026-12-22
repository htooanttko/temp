import { NextResponse } from "next/server";
import { getOptionalCurrentUser } from "@/features/users/services/get-optional-current-user";
import { transitionProjectPublication } from "@/features/projects/repositories/prisma-projects";

type Context = RouteContext<"/api/unpublish/[projectId]">;

export async function POST(_request: Request, context: Context) {
  const user = await getOptionalCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { projectId } = await context.params;
  const project = await transitionProjectPublication({ projectId, userId: user.id, slug: "", publish: false });
  if (!project) return NextResponse.json({ error: "Published project not found." }, { status: 404 });
  return NextResponse.json({ data: { id: project.id, status: project.status, slug: project.slug } });
}
