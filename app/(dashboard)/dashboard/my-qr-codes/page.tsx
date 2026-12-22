import { Suspense } from "react";
import { QrManager } from "@/features/qr-codes/components/QrManager";

export default function DashboardQrCodesPage({ searchParams }: PageProps<"/dashboard/my-qr-codes">) {
  return <main className="space-y-6"><div><h1 className="text-3xl font-bold">My QR codes</h1><p className="mt-2 text-stone-700">View, download, copy, and share generated QR codes.</p></div><Suspense fallback={<p>Loading QR management…</p>}><QrPageContent searchParams={searchParams} /></Suspense></main>;
}

async function QrPageContent({ searchParams }: { searchParams: PageProps<"/dashboard/my-qr-codes">["searchParams"] }) {
  const params = await searchParams;
  const projectId = typeof params.projectId === "string" ? params.projectId : "";
  return <QrManager initialProjectId={projectId} />;
}
