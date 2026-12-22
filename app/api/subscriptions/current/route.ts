import { NextResponse } from "next/server";
import { ensureCurrentUser } from "@/features/users/services/ensure-current-user";
import { getUserSubscription } from "@/features/subscriptions/services/subscription-service";

export async function GET() {
  try {
    const user = await ensureCurrentUser();
    const subscription = await getUserSubscription(user.id);
    return NextResponse.json({ data: subscription });
  } catch {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
}
