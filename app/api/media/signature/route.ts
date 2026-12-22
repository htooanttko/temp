import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCloudinaryConfig } from "@/config/environment";
import { getUploadPolicy } from "@/config/uploads";
import { getOptionalCurrentUser } from "@/features/users/services/get-optional-current-user";
import { mediaSignatureInputSchema } from "@/features/media/schemas/media";
import { guestProjectCookieName } from "@/features/projects/services/guest-draft-capability";
import { resolveProjectAccess } from "@/features/projects/services/project-access";
import { signCloudinaryParameters } from "@/lib/cloudinary/signatures";
import { enforceUploadRateLimit, UploadRateLimitError } from "@/lib/redis/upload-rate-limit";

export async function POST(request: Request) {
  try {
    const raw: unknown = await request.json();
    const parsed = mediaSignatureInputSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Invalid upload request." }, { status: 400 });
    const input = parsed.data;
    const policy = getUploadPolicy(input.kind);
    if (!(policy.mimeTypes as readonly string[]).includes(input.mimeType)) return NextResponse.json({ error: "This file type is not allowed." }, { status: 415 });
    if (input.fileSize > policy.maxBytes) return NextResponse.json({ error: "This file exceeds the upload size limit." }, { status: 413 });
    const user = await getOptionalCurrentUser();
    const token = (await cookies()).get(guestProjectCookieName(input.projectId))?.value;
    const access = await resolveProjectAccess({ projectId: input.projectId, userId: user?.id ?? null, guestToken: token });
    if (access.project.status === "ARCHIVED") return NextResponse.json({ error: "Archived projects cannot receive uploads." }, { status: 409 });
    await enforceUploadRateLimit(access.userId ?? access.guestTokenHash ?? input.projectId);

    const { cloudName, apiKey, apiSecret, apiBaseUrl } = getCloudinaryConfig();
    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = `mrantt_${input.projectId}_${randomBytes(16).toString("hex")}`;
    const signedParameters = {
      allowed_formats: [...policy.formats].join(","),
      overwrite: false,
      public_id: publicId,
      timestamp,
    };
    return NextResponse.json({
      data: {
        cloudName,
        apiKey,
        timestamp,
        signature: signCloudinaryParameters(signedParameters, apiSecret),
        publicId,
        resourceType: policy.resourceType,
        allowedFormats: policy.formats,
        maxBytes: policy.maxBytes,
        uploadUrl: `${apiBaseUrl}/v1_1/${cloudName}/${policy.resourceType}/upload`,
      },
    });
  } catch (error) {
    if (error instanceof UploadRateLimitError) return NextResponse.json({ error: error.message }, { status: 429 });
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    if (error instanceof Error && error.name === "ProjectNotFoundError") return NextResponse.json({ error: "Project not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not authorize this upload." }, { status: 503 });
  }
}
