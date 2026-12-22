import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { isClerkConfigured } from "@/config/environment";
import { ensureCurrentUser } from "@/features/users/services/ensure-current-user";

const links = [
  ["/dashboard", "Overview"],
  ["/dashboard/my-websites", "My websites"],
  ["/dashboard/my-qr-codes", "My QR codes"],
  ["/dashboard/subscription", "Subscription"],
  ["/dashboard/usage", "Usage"],
  ["/dashboard/settings", "Account settings"],
] as const;

export default function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <Suspense fallback={<main className="p-8">Loading account…</main>}><ProtectedDashboard>{children}</ProtectedDashboard></Suspense>;
}

async function ProtectedDashboard({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  if (!isClerkConfigured()) redirect("/sign-in");
  try { await ensureCurrentUser(); } catch { redirect("/sign-in"); }
  return <div className="min-h-screen bg-stone-50 text-stone-950">
    <header className="border-b border-black/10 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4"><Link className="text-lg font-bold" href="/">Mr. Antt</Link><Link className="text-sm underline" href="/templates">Create a website</Link></div>
    </header>
    <div className="mx-auto grid max-w-7xl gap-6 px-5 py-7 md:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="h-fit rounded-lg border border-black/10 bg-white p-3" aria-label="Dashboard navigation"><nav className="grid gap-1">{links.map(([href, label]) => <Link key={href} href={href} className="rounded px-3 py-2 text-sm hover:bg-stone-100">{label}</Link>)}</nav></aside>
      <div className="min-w-0">{children}</div>
    </div>
  </div>;
}
