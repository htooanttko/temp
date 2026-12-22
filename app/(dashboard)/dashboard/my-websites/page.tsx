import Link from "next/link";
import { WebsiteManager } from "@/features/dashboard/components/WebsiteManager";

export default function MyWebsitesPage() {
  return <main className="space-y-6"><div className="flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-3xl font-bold">My websites</h1><p className="mt-2 text-stone-700">Edit drafts, publish websites, and manage existing links.</p></div><Link className="rounded bg-stone-900 px-4 py-2 text-sm text-white" href="/templates">Create website</Link></div><WebsiteManager /></main>;
}
