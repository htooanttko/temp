"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface Website { id: string; title: string; status: string; slug: string | null; templateSlug: string; updatedAt: string; }
function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value && typeof value === "object" && !Array.isArray(value)); }

export function WebsiteManager() {
  const [items, setItems] = useState<Website[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [status, setStatus] = useState("Loading websites…");
  const [busyId, setBusyId] = useState<string | null>(null);
  async function load(cursor?: string, append = false) {
    const response = await fetch(`/api/projects?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || !isRecord(body) || !Array.isArray(body.data)) throw new Error(isRecord(body) && typeof body.error === "string" ? body.error : "Could not load websites.");
    const page = body.data.filter(isRecord) as unknown as Website[];
    setItems((current) => append ? [...current, ...page] : page);
    setNextCursor(typeof body.nextCursor === "string" ? body.nextCursor : null);
    setStatus("");
  }
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => load()).catch((error: unknown) => { if (!cancelled) setStatus(error instanceof Error ? error.message : "Could not load websites."); });
    return () => { cancelled = true; };
  }, []);
  async function mutate(id: string, action: "publish" | "unpublish" | "archive") {
    setBusyId(id);
    try {
      if (action === "archive" && !window.confirm("Archive this website? This removes it from your active list.")) return;
      const response = action === "archive"
        ? await fetch(`/api/projects/${encodeURIComponent(id)}`, { method: "DELETE" })
        : await fetch(`/api/${action}/${encodeURIComponent(id)}`, { method: "POST" });
      if (!response.ok) throw new Error("Could not update this website.");
      await load();
      setStatus(action === "archive" ? "Website archived." : `Website ${action === "publish" ? "published" : "unpublished"}.`);
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not update this website."); }
    finally { setBusyId(null); }
  }
  return <div className="space-y-4"><p role="status" aria-live="polite" className="text-sm text-stone-700">{status}</p>{items.length ? <div className="space-y-3">{items.map((item) => <article key={item.id} className="rounded-lg border border-black/10 bg-white p-4"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="font-semibold">{item.title}</h2><p className="mt-1 text-sm text-stone-600">{item.templateSlug} · {item.status.toLowerCase()} · Updated {new Date(item.updatedAt).toLocaleDateString()}</p>{item.status === "PUBLISHED" && item.slug ? <Link className="mt-2 inline-block break-all text-sm underline" href={`/p/${item.slug}`} target="_blank">/p/{item.slug}</Link> : null}</div><div className="flex flex-wrap gap-2"><Link className="rounded border px-3 py-2 text-sm" href={`/editor/${item.id}`}>Edit</Link>{item.status === "PUBLISHED" ? <><Link className="rounded border px-3 py-2 text-sm" href={`/dashboard/my-qr-codes?projectId=${encodeURIComponent(item.id)}`}>QR code</Link><button className="rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={busyId === item.id} onClick={() => void mutate(item.id, "unpublish")} type="button">Unpublish</button></> : <button className="rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={busyId === item.id} onClick={() => void mutate(item.id, "publish")} type="button">Publish</button>}<button className="rounded border border-red-300 px-3 py-2 text-sm text-red-800 disabled:opacity-50" disabled={busyId === item.id} onClick={() => void mutate(item.id, "archive")} type="button">Archive</button></div></div></article>)}</div> : <p className="rounded-lg border border-dashed bg-white p-5 text-sm text-stone-600">{status || "No websites found."}</p>}{nextCursor ? <button className="rounded border px-4 py-2 text-sm" type="button" onClick={() => void load(nextCursor, true).catch((error: unknown) => setStatus(error instanceof Error ? error.message : "Could not load more websites."))}>Load more websites</button> : null}</div>;
}
