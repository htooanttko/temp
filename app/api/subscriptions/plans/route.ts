import { NextResponse } from "next/server";
import { getAvailablePlans } from "@/features/subscriptions/services/subscription-service";

export async function GET() {
  try {
    const plans = await getAvailablePlans();
    return NextResponse.json({ data: plans });
  } catch {
    return NextResponse.json({ error: "Plans are temporarily unavailable." }, { status: 503 });
  }
}
