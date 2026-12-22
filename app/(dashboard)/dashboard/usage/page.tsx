import Link from "next/link";
import { ensureCurrentUser } from "@/features/users/services/ensure-current-user";
import { getUsageSummary } from "@/features/dashboard/services/dashboard-service";

export default async function UsagePage() {
  const user = await ensureCurrentUser();
  const usage = await getUsageSummary(user.id);
  return <main className="space-y-6"><div><h1 className="text-3xl font-bold">Usage</h1><p className="mt-2 text-stone-700">QR allowance comes from your active subscription and recorded generation events.</p></div>
    <section className="rounded-lg border border-black/10 bg-white p-5"><div className="flex items-baseline justify-between gap-4"><h2 className="font-semibold">QR codes</h2><span className="text-sm">{usage.plan ? `${usage.plan.qrUsed} of ${usage.plan.qrLimit} used` : "No plan allowance"}</span></div><div className="mt-3 h-3 overflow-hidden rounded-full bg-stone-200" role="progressbar" aria-label="QR allowance used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={usage.percent}><div className="h-full bg-stone-900" style={{ width: `${usage.percent}%` }} /></div><p className="mt-2 text-sm text-stone-600">{usage.plan ? `${usage.plan.name} · ${usage.plan.status.toLowerCase()} · ${usage.plan.qrLimit - usage.plan.qrUsed} remaining` : "Choose a plan to enable QR generation."}</p>{usage.plan?.periodEnd ? <p className="mt-1 text-xs text-stone-600">Current billing period ends {new Date(usage.plan.periodEnd).toLocaleDateString()}.</p> : null}</section>
    <section className="space-y-3"><h2 className="text-lg font-semibold">Generation history</h2>{usage.records.length ? <div className="divide-y rounded-lg border border-black/10 bg-white">{usage.records.map((record) => <div key={record.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm"><div><p className="font-medium">QR code generated</p><p className="text-stone-600">{record.subscription?.plan.name ?? "Subscription"}</p></div><time dateTime={record.createdAt.toISOString()}>{record.createdAt.toLocaleString()}</time></div>)}</div> : <p className="rounded-lg border border-dashed bg-white p-5 text-sm text-stone-600">No usage recorded yet. <Link className="underline" href="/dashboard/my-qr-codes">Manage QR codes</Link>.</p>}</section>
  </main>;
}
