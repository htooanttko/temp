import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { listProjectMedia } from "@/features/media/repositories/prisma-media-assets";
import { getOptionalCurrentUser } from "@/features/users/services/get-optional-current-user";
import { guestProjectCookieName } from "@/features/projects/services/guest-draft-capability";
import { resolveProjectAccess } from "@/features/projects/services/project-access";
import { projectIdSchema } from "@/features/media/schemas/media";

export async function GET(request: Request) {
  try {
    const projectId = new URL(request.url).searchParams.get("projectId");
    const parsedProjectId = projectIdSchema.safeParse(projectId);
    if (!parsedProjectId.success) return NextResponse.json({ error: "A valid projectId is required." }, { status: 400 });
    const validProjectId = parsedProjectId.data;
    const user = await getOptionalCurrentUser();
    const token = (await cookies()).get(guestProjectCookieName(validProjectId))?.value;
    const access = await resolveProjectAccess({ projectId: validProjectId, userId: user?.id ?? null, guestToken: token });
    const assets = await listProjectMedia({ projectId: validProjectId, userId: access.userId, guestTokenHash: access.guestTokenHash });
    return NextResponse.json({ data: assets.map((asset) => ({ id: asset.id, projectId: asset.projectId, secureUrl: asset.secureUrl, publicId: asset.publicId, resourceType: asset.resourceType, format: asset.format, fileSize: asset.fileSize.toString(), width: asset.width, height: asset.height, duration: asset.duration, createdAt: asset.createdAt })) });
  } catch (error) {
    if (error instanceof Error && error.name === "ProjectNotFoundError") return NextResponse.json({ error: "Project not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not list project media." }, { status: 503 });
  }
}
