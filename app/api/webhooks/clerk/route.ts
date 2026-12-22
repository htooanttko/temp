import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { getServerSecret } from "@/config/environment";
import { createPrismaClerkWebhookStore } from "@/features/users/repositories/prisma-clerk-webhook-store";
import { processClerkWebhook } from "@/features/users/services/process-clerk-webhook";
import { getPrismaClient } from "@/lib/prisma/client";
import type { NextRequest } from "next/server";

export async function POST(request: NextRequest) {
  let event: Awaited<ReturnType<typeof verifyWebhook>>;
  try {
    event = await verifyWebhook(request, {
      signingSecret: getServerSecret("CLERK_WEBHOOK_SECRET"),
    });
  } catch {
    return Response.json({ error: "Invalid webhook signature." }, { status: 400 });
  }

  const eventId = request.headers.get("svix-id");
  if (!eventId) {
    return Response.json({ error: "Missing webhook event ID." }, { status: 400 });
  }

  const prisma = getPrismaClient();
  const change =
    event.type === "user.created" || event.type === "user.updated"
      ? {
          kind: "upsert-user" as const,
          user: {
            clerkId: event.data.id,
            email:
              event.data.email_addresses.find(
                (address) => address.id === event.data.primary_email_address_id,
              )?.email_address ?? event.data.email_addresses[0]?.email_address ?? null,
            name: [event.data.first_name, event.data.last_name].filter(Boolean).join(" ") || null,
            avatar: event.data.image_url || null,
          },
        }
      : event.type === "user.deleted" && event.data.id
        ? { kind: "delete-user" as const, clerkId: event.data.id }
        : { kind: "no-op" as const };

  try {
    const result = await processClerkWebhook(createPrismaClerkWebhookStore(prisma), {
      eventId,
      eventType: event.type,
      change,
    });
    return Response.json({ received: true, duplicate: result.duplicate });
  } catch {
    console.error("Clerk webhook processing failed", {
      eventType: event.type,
      eventId,
    });
    return Response.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
