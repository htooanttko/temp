import { Suspense } from "react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { QrManager } from "@/features/qr-codes/components/QrManager";

export default function QrPage({ searchParams }: PageProps<"/qr">) {
  return <><SiteHeader /><main className="mx-auto w-full max-w-4xl flex-1 space-y-7 px-5 py-10"><div><h1 className="text-3xl font-bold">My QR codes</h1><p className="mt-2 text-stone-700">Generate, download, copy, and share QR codes for your published websites.</p></div><Suspense fallback={<p>Loading QR management…</p>}><QrPageContent searchParams={searchParams} /></Suspense></main></>;
}

async function QrPageContent({ searchParams }: { searchParams: PageProps<"/qr">["searchParams"] }) {
  const params = await searchParams;
  const projectId = typeof params.projectId === "string" ? params.projectId : "";
  return <QrManager initialProjectId={projectId} />;
}
