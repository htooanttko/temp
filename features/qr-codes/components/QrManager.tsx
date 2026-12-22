"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QrCodeCard, type QrCodeItem } from "@/features/qr-codes/components/QrCodeCard";

interface ProjectOption { id: string; title: string; status: string; }
interface Usage { planName: string | null; limit: number; used: number; status: string | null; }

function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value && typeof value === "object" && !Array.isArray(value)); }

export function QrManager({ initialProjectId = "" }: { initialProjectId?: string }) {
  const [items, setItems] = useState<QrCodeItem[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [usage, setUsage] = useState<Usage>({ planName: null, limit: 0, used: 0, status: null });
  const [projectId, setProjectId] = useState(initialProjectId);
  const [foreground, setForeground] = useState("#111111");
  const [background, setBackground] = useState("#ffffff");
  const [message, setMessage] = useState("Loading QR codes…");
  const [busy, setBusy] = useState(false);

  async function load() {
    const [qrResponse, projectResponse] = await Promise.all([fetch("/api/qr?limit=50"), fetch("/api/projects?limit=50")]);
    if (qrResponse.status === 401 || projectResponse.status === 401) {
      setMessage("Sign in to manage your QR codes.");
      return;
    }
    const qrBody: unknown = await qrResponse.json().catch(() => null);
    const projectBody: unknown = await projectResponse.json().catch(() => null);
    if (!qrResponse.ok || !isRecord(qrBody) || !Array.isArray(qrBody.data)) throw new Error("Could not load your QR codes.");
    if (!projectResponse.ok || !isRecord(projectBody) || !Array.isArray(projectBody.data)) throw new Error("Could not load your websites.");
    setItems(qrBody.data.filter(isRecord) as unknown as QrCodeItem[]);
    setProjects(projectBody.data.filter(isRecord) as unknown as ProjectOption[]);
    if (isRecord(qrBody.usage)) setUsage(qrBody.usage as unknown as Usage);
    setMessage("");
  }

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => load()).catch((error: unknown) => {
      if (!cancelled) setMessage(error instanceof Error ? error.message : "Could not load QR codes.");
    });
    return () => { cancelled = true; };
  }, []);

  async function generate() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/qr", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ projectId, design: { foreground, background } }) });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(isRecord(body) && typeof body.error === "string" ? body.error : "Could not generate QR code.");
      await load();
      setMessage(isRecord(body) && body.created === false ? "This published website already has a QR code. No allowance was used." : "QR code generated.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not generate QR code.");
    } finally { setBusy(false); }
  }

  async function disable(id: string) {
    setBusy(true);
    try {
      const response = await fetch(`/api/qr/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not disable QR code.");
      await load();
      setMessage("QR disabled. Its allowance remains used.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not disable QR code."); }
    finally { setBusy(false); }
  }

  const publishedProjects = projects.filter((project) => project.status === "PUBLISHED");
  return <div className="space-y-8">
    <section className="space-y-4 rounded-lg border border-black/10 bg-white p-5">
      <h2 className="text-lg font-semibold">Generate a QR code</h2>
      <label className="block space-y-1 text-sm"><span>Published website</span><select className="w-full rounded border px-3 py-2" value={projectId} onChange={(event) => setProjectId(event.target.value)}><option value="">Choose a website</option>{publishedProjects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label>
      <div className="flex flex-wrap gap-5">
        <label className="flex items-center gap-2 text-sm">Foreground <input aria-label="QR foreground colour" type="color" value={foreground} onChange={(event) => setForeground(event.target.value)} /></label>
        <label className="flex items-center gap-2 text-sm">Background <input aria-label="QR background colour" type="color" value={background} onChange={(event) => setBackground(event.target.value)} /></label>
      </div>
      <p className="text-sm text-stone-600">High-contrast colours are required for scanning. Existing QR codes can be downloaded again without using another allowance.</p>
      <button className="rounded bg-stone-900 px-4 py-2 text-sm text-white disabled:opacity-50" type="button" disabled={busy || !projectId} onClick={() => void generate()}>{busy ? "Working…" : "Generate QR code"}</button>
      <p role="status" aria-live="polite" className="text-sm text-stone-700">{message}</p>
    </section>

    <section className="space-y-4">
      <div><h2 className="text-lg font-semibold">Your QR codes</h2><p className="mt-1 text-sm text-stone-700">{usage.planName ? `${usage.used} of ${usage.limit} QR codes used · ${usage.status?.toLowerCase()}` : "No active subscription allowance."}</p><p className="mt-1 text-xs text-stone-600">Disabling a QR prevents new exports from this dashboard. Copies already downloaded may still open the published website.</p></div>
      {items.length ? <div className="space-y-3">{items.map((item) => <QrCodeCard key={item.id} item={item} onDisable={(id) => void disable(id)} />)}</div> : <p className="rounded-lg border border-dashed p-5 text-sm text-stone-600">No QR codes yet. Publish a website and generate one above.</p>}
      {message === "Sign in to manage your QR codes." ? <Link className="underline" href="/sign-in">Sign in</Link> : null}
    </section>
  </div>;
}
