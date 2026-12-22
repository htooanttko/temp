import { NextResponse } from "next/server";
import { ensureCurrentUser } from "@/features/users/services/ensure-current-user";
import { getDashboardOverview } from "@/features/dashboard/services/dashboard-service";

export async function GET() {
  try {
    const user = await ensureCurrentUser();
    return NextResponse.json({ data: await getDashboardOverview(user.id) });
  } catch {
    return NextResponse.json({ error: "Could not load dashboard overview." }, { status: 401 });
  }
}
