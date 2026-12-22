import Link from "next/link";
import { ensureCurrentUser } from "@/features/users/services/ensure-current-user";
import { getDashboardOverview } from "@/features/dashboard/services/dashboard-service";

export default async function DashboardOverviewPage() {
  const user = await ensureCurrentUser();
  const overview = await getDashboardOverview(user.id);
  const cards = [
    ["Websites", overview.counts.projects, "/dashboard/my-websites"],
    ["Published", overview.counts.publishedWebsites, "/dashboard/my-websites"],
    ["Active QR codes", overview.counts.qrCodes, "/dashboard/my-qr-codes"],
  ] as const;
  return <main className="space-y-8">
    <div><p className="text-sm text-stone-600">Welcome back</p><h1 className="mt-1 text-3xl font-bold">{user.name || user.email || "Your dashboard"}</h1><p className="mt-2 text-stone-700">Manage your websites, QR codes, and plan.</p></div>
    <section className="grid gap-4 sm:grid-cols-3" aria-label="Account overview">{cards.map(([label, value, href]) => <Link key={label} href={href} className="rounded-lg border border-black/10 bg-white p-5"><p className="text-sm text-stone-600">{label}</p><p className="mt-2 text-3xl font-semibold">{value}</p></Link>)}</section>
    <section className="rounded-lg border border-black/10 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-lg font-semibold">Subscription</h2>{overview.subscription ? <p className="mt-1 text-sm text-stone-700">{overview.subscription.planName} · {overview.subscription.status.toLowerCase()}</p> : <p className="mt-1 text-sm text-stone-700">No active plan</p>}</div><Link className="rounded border px-3 py-2 text-sm" href="/dashboard/subscription">Manage plan</Link></div>
      {overview.subscription ? <p className="mt-3 text-sm">{overview.subscription.qrUsed} of {overview.subscription.qrLimit} QR codes used</p> : <p className="mt-3 text-sm text-stone-600">Review available plans to enable QR generation.</p>}
    </section>
    <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Recent websites</h2><Link className="text-sm underline" href="/dashboard/my-websites">View all</Link></div>{overview.recentProjects.length ? <div className="divide-y rounded-lg border border-black/10 bg-white">{overview.recentProjects.map((project) => <div key={project.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-medium">{project.title}</p><p className="text-xs text-stone-600">{project.template.slug} · {project.status.toLowerCase()}</p></div><Link className="rounded border px-3 py-2 text-sm" href={`/editor/${project.id}`}>Edit</Link></div>)}</div> : <div className="rounded-lg border border-dashed bg-white p-5 text-sm text-stone-600">You have not saved a website yet. <Link className="underline" href="/templates">Choose a template</Link>.</div>}</section>
  </main>;
}
