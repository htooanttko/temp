import { Suspense } from "react";
import Link from "next/link";
import { MockCheckoutButton } from "@/features/payments/components/MockCheckoutButton";

type MockCheckoutSearchParams = Promise<{ planId?: string | string[]; complete?: string | string[] }>;

export default function MockCheckoutPage({ searchParams }: { searchParams: MockCheckoutSearchParams }) {
  return <Suspense fallback={<main className="mx-auto max-w-xl p-8">Loading test checkout…</main>}><CheckoutContent searchParams={searchParams} /></Suspense>;
}

async function CheckoutContent({ searchParams }: { searchParams: MockCheckoutSearchParams }) {
  const query = await searchParams;
  const planId = typeof query.planId === "string" ? query.planId : "";
  if (query.complete === "1") return <main className="mx-auto max-w-xl space-y-3 p-8"><h1 className="text-2xl font-semibold">Test subscription activated</h1><p>The verified development payment events were processed. You can return to the app.</p><Link className="underline" href="/">Return home</Link></main>;
  if (!planId) return <main className="mx-auto max-w-xl p-8"><h1 className="text-2xl font-semibold">Test checkout unavailable</h1><p className="mt-2">The selected plan is missing. Return to pricing and try again.</p></main>;
  return <main className="mx-auto max-w-xl space-y-4 p-8">
    <h1 className="text-2xl font-semibold">Development test checkout</h1>
    <p>This local-only flow records a simulated payment through the same verified event processor used by provider webhooks.</p>
    <MockCheckoutButton planId={planId} />
  </main>;
}
