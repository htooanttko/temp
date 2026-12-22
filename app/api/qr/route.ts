import { NextResponse } from "next/server";
import { ensureCurrentUser } from "@/features/users/services/ensure-current-user";
import { generateQrSchema } from "@/features/qr-codes/schemas/qr";
import { generateQrCode, getQrDashboardData, QrAllowanceExceededError, QrProjectUnavailableError, QrSubscriptionRequiredError } from "@/features/qr-codes/services/qr-code-service";
import { enforceFeatureRateLimit, FeatureRateLimitError } from "@/lib/redis/feature-rate-limit";

export async function GET(request: Request) {
  try {
    const user = await ensureCurrentUser();
    const url = new URL(request.url);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 20) || 20, 1), 50);
    const cursor = url.searchParams.get("cursor") || undefined;
    const data = await getQrDashboardData(user.id, { limit, cursor });
    return NextResponse.json({ data: data.items, usage: data.usage, nextCursor: data.nextCursor });
  } catch {
    return NextResponse.json({ error: "Could not load QR codes." }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await ensureCurrentUser();
    const raw: unknown = await request.json();
    const parsed = generateQrSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Invalid QR configuration.", details: parsed.error.flatten() }, { status: 400 });
    await enforceFeatureRateLimit({ feature: "qr-generate", actorKey: user.id, maxRequests: 10, windowSeconds: 600 });
    const result = await generateQrCode({ userId: user.id, projectId: parsed.data.projectId, design: parsed.data.design ?? { foreground: "#111111", background: "#ffffff" } });
    return NextResponse.json({ data: result.qrCode, created: result.created }, { status: result.created ? 201 : 200 });
  } catch (error) {
    if (error instanceof QrProjectUnavailableError) return NextResponse.json({ error: error.message }, { status: 422 });
    if (error instanceof QrSubscriptionRequiredError) return NextResponse.json({ error: error.message, code: "SUBSCRIPTION_REQUIRED" }, { status: 402 });
    if (error instanceof QrAllowanceExceededError) return NextResponse.json({ error: error.message, code: "QR_ALLOWANCE_EXCEEDED" }, { status: 409 });
    if (error instanceof FeatureRateLimitError) return NextResponse.json({ error: error.message }, { status: 429 });
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    return NextResponse.json({ error: "Could not generate QR code." }, { status: 503 });
  }
}
