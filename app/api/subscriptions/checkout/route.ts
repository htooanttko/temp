import { NextResponse } from "next/server";
import { ensureCurrentUser } from "@/features/users/services/ensure-current-user";
import { createPlanCheckout, PlanUnavailableError } from "@/features/subscriptions/services/subscription-service";
import { planCheckoutSchema } from "@/features/subscriptions/schemas/checkout";

export async function POST(request: Request) {
  try {
    const user = await ensureCurrentUser();
    const raw: unknown = await request.json();
    const parsed = planCheckoutSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Invalid plan selection." }, { status: 400 });
    const session = await createPlanCheckout({ userId: user.id, email: user.email, planId: parsed.data.planId });
    return NextResponse.json({ data: session });
  } catch (error) {
    if (error instanceof PlanUnavailableError) return NextResponse.json({ error: error.message }, { status: 422 });
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    return NextResponse.json({ error: "Could not start checkout." }, { status: 503 });
  }
}
