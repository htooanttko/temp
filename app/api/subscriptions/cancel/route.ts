import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureCurrentUser } from "@/features/users/services/ensure-current-user";
import { cancelUserSubscription } from "@/features/subscriptions/services/subscription-service";

const inputSchema = z.object({ subscriptionId: z.string().min(1).max(64) }).strict();

export async function POST(request: Request) {
  try {
    const user = await ensureCurrentUser();
    const parsed = inputSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid subscription selection." }, { status: 400 });
    await cancelUserSubscription({ userId: user.id, subscriptionId: parsed.data.subscriptionId });
    return NextResponse.json({ data: { status: "CANCELLED" } });
  } catch {
    return NextResponse.json({ error: "Could not cancel this subscription. Check its status or try again." }, { status: 503 });
  }
}
