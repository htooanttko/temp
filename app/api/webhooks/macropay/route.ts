import { NextResponse } from "next/server";
import { processPaymentWebhook } from "@/features/payments/services/process-payment-webhook";
import { getPaymentProvider } from "@/lib/payments/provider";
import { MacropayWebhookVerificationError } from "@/lib/payments/macropay-provider";
export async function POST(request: Request) {
  const body = await request.text();
  try {
    const event = await getPaymentProvider().verifyWebhook(body, request.headers);
    const result = await processPaymentWebhook("macropay", event);
    return NextResponse.json({ received: true, duplicate: result.duplicate });
  } catch (error) {
    if (error instanceof MacropayWebhookVerificationError) {
      return NextResponse.json({ error: "Webhook could not be verified." }, { status: 401 });
    }
    return NextResponse.json({ error: "Verified webhook processing failed; Macropay should retry." }, { status: 503 });
  }
}
