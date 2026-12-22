import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  deleteMediaAssetRecord,
  findActiveProjectDocuments,
  findMediaAssetById,
} from "@/features/media/repositories/prisma-media-assets";
import { mediaIdSchema } from "@/features/media/schemas/media";
import { getOptionalCurrentUser } from "@/features/users/services/get-optional-current-user";
import { guestProjectCookieName, hashGuestDraftCapability } from "@/features/projects/services/guest-draft-capability";
import { destroyCloudinaryAsset } from "@/lib/cloudinary/client";

type Context = RouteContext<"/api/media/[mediaId]">;

export async function DELETE(_request: Request, context: Context) {
  try {
    const { mediaId } = await context.params;
    if (!mediaIdSchema.safeParse(mediaId).success) return NextResponse.json({ error: "Media asset not found." }, { status: 404 });
    const asset = await findMediaAssetById(mediaId);
    if (!asset?.projectId) return NextResponse.json({ error: "Media asset not found." }, { status: 404 });
    const user = await getOptionalCurrentUser();
    const token = (await cookies()).get(guestProjectCookieName(asset.projectId))?.value;
    const guestTokenHash = token ? hashGuestDraftCapability(token) : null;
    const ownsAsset = user
      ? asset.userId === user.id
      : asset.userId === null && asset.guestTokenHash !== null && asset.guestTokenHash === guestTokenHash && Boolean(asset.guestExpiresAt && asset.guestExpiresAt > new Date());
    if (!ownsAsset) {
      return NextResponse.json({ error: "Media asset not found." }, { status: 404 });
    }
    const documents = await findActiveProjectDocuments({ userId: user?.id ?? null, projectId: asset.projectId });
    const isReferenced = documents.some((project) => JSON.stringify([project.content, project.theme, project.settings]).includes(asset.secureUrl));
    if (isReferenced) {
      return NextResponse.json({ error: "Remove this media from every active project before deleting it." }, { status: 409 });
    }
    await destroyCloudinaryAsset(asset.publicId, asset.resourceType === "IMAGE" ? "image" : "video");
    await deleteMediaAssetRecord(asset.id);
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof Error && error.name === "ProjectNotFoundError") return NextResponse.json({ error: "Media asset not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not delete media asset." }, { status: 503 });
  }
}
