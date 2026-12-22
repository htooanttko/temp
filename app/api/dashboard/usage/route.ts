import { NextResponse } from "next/server";
import { ensureCurrentUser } from "@/features/users/services/ensure-current-user";
import { getUsageSummary } from "@/features/dashboard/services/dashboard-service";

export async function GET(request: Request) {
  try {
    const user = await ensureCurrentUser();
    const url = new URL(request.url);
    const parsedLimit = Number(url.searchParams.get("limit") ?? 20);
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(Math.floor(parsedLimit), 1), 50) : 20;
    return NextResponse.json({ data: await getUsageSummary(user.id, { limit, cursor: url.searchParams.get("cursor") || undefined }) });
  } catch {
    return NextResponse.json({ error: "Could not load usage history." }, { status: 401 });
  }
}
