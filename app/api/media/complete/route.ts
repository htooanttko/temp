import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUploadPolicy } from "@/config/uploads";
import { createMediaAsset, findMediaAssetByPublicId } from "@/features/media/repositories/prisma-media-assets";
import { completeMediaUploadSchema } from "@/features/media/schemas/media";
import { getOptionalCurrentUser } from "@/features/users/services/get-optional-current-user";
import { guestProjectCookieName } from "@/features/projects/services/guest-draft-capability";
import { resolveProjectAccess } from "@/features/projects/services/project-access";
import { getCloudinaryConfig } from "@/config/environment";
import { findCloudinaryAsset } from "@/lib/cloudinary/client";
import { destroyCloudinaryAsset } from "@/lib/cloudinary/client";
import { verifyCloudinaryUploadResponse } from "@/lib/cloudinary/signatures";

export async function POST(request: Request) {
  try {
    const raw: unknown = await request.json();
    const parsed = completeMediaUploadSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Invalid upload completion." }, { status: 400 });
    const input = parsed.data;
    const user = await getOptionalCurrentUser();
    const token = (await cookies()).get(guestProjectCookieName(input.projectId))?.value;
    const access = await resolveProjectAccess({ projectId: input.projectId, userId: user?.id ?? null, guestToken: token });
    if (access.project.status === "ARCHIVED") return NextResponse.json({ error: "Archived projects cannot receive uploads." }, { status: 409 });
    const policy = getUploadPolicy(input.kind);
    const expectedPrefix = `mrantt_${input.projectId}_`;
    if (!input.publicId.startsWith(expectedPrefix)) return NextResponse.json({ error: "Upload does not belong to this project." }, { status: 403 });
    const { apiSecret } = getCloudinaryConfig();
    if (!verifyCloudinaryUploadResponse({ publicId: input.publicId, version: input.version, signature: input.signature, apiSecret })) {
      return NextResponse.json({ error: "Cloudinary upload signature is invalid." }, { status: 403 });
    }

    const existing = await findMediaAssetByPublicId(input.publicId);
    if (existing) {
      if (existing.projectId !== input.projectId || existing.userId !== access.userId || existing.guestTokenHash !== access.guestTokenHash) {
        return NextResponse.json({ error: "Upload is already associated with another owner." }, { status: 409 });
      }
      return NextResponse.json({ data: toMediaView(existing) });
    }

    const asset = await findCloudinaryAsset(input.publicId, policy.resourceType);
    if (!asset) return NextResponse.json({ error: "The uploaded file was not found in Cloudinary." }, { status: 422 });
    if (asset.bytes > policy.maxBytes || !(policy.formats as readonly string[]).includes(asset.format.toLowerCase())) {
      await destroyCloudinaryAsset(asset.public_id, policy.resourceType);
      return NextResponse.json({ error: "Cloudinary rejected this file's verified format or size." }, { status: 422 });
    }
    let databaseAsset;
    try {
      databaseAsset = await createMediaAsset({
        userId: access.userId,
        guestTokenHash: access.guestTokenHash,
        guestExpiresAt: access.userId ? null : access.project.guestExpiresAt,
        projectId: input.projectId,
        publicId: asset.public_id,
        secureUrl: asset.secure_url,
        resourceType: input.kind === "image" ? "IMAGE" : "AUDIO",
        format: asset.format.toLowerCase(),
        fileSize: BigInt(asset.bytes),
        width: asset.width ?? null,
        height: asset.height ?? null,
        duration: asset.duration ?? null,
      });
    } catch (error) {
      const raced = await findMediaAssetByPublicId(input.publicId).catch(() => null);
      if (raced && raced.projectId === input.projectId && raced.userId === access.userId && raced.guestTokenHash === access.guestTokenHash) {
        return NextResponse.json({ data: toMediaView(raced) });
      }
      await destroyCloudinaryAsset(asset.public_id, policy.resourceType).catch(() => undefined);
      throw error;
    }
    return NextResponse.json({ data: toMediaView(databaseAsset) }, { status: 201 });
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    if (error instanceof Error && error.name === "ProjectNotFoundError") return NextResponse.json({ error: "Project not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not verify uploaded media." }, { status: 503 });
  }
}

function toMediaView(asset: {
  id: string;
  projectId: string | null;
  secureUrl: string;
  publicId: string;
  resourceType: string;
  format: string;
  fileSize: bigint;
  width: number | null;
  height: number | null;
  duration: number | null;
  createdAt: Date;
}) {
  return { id: asset.id, projectId: asset.projectId, secureUrl: asset.secureUrl, publicId: asset.publicId, resourceType: asset.resourceType, format: asset.format, fileSize: asset.fileSize.toString(), width: asset.width, height: asset.height, duration: asset.duration, createdAt: asset.createdAt };
}
