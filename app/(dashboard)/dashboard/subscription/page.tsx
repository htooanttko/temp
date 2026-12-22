import { SubscriptionManager } from "@/features/dashboard/components/SubscriptionManager";

export default function SubscriptionPage() {
  return <main className="space-y-6"><div><h1 className="text-3xl font-bold">Subscription</h1><p className="mt-2 text-stone-700">Review your plan, billing period, and QR allowance.</p></div><SubscriptionManager /></main>;
}
