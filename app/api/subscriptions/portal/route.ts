import { NextResponse } from "next/server";
import { ensureCurrentUser } from "@/features/users/services/ensure-current-user";
import { createUserCustomerPortal, PlanUnavailableError } from "@/features/subscriptions/services/subscription-service";

export async function POST() {
  try {
    const user = await ensureCurrentUser();
    return NextResponse.json({ data: await createUserCustomerPortal(user.id) });
  } catch (error) {
    if (error instanceof PlanUnavailableError) return NextResponse.json({ error: error.message }, { status: 422 });
    return NextResponse.json({ error: "Could not open the subscription portal." }, { status: 503 });
  }
}
