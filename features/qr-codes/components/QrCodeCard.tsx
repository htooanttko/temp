"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import QRCode from "qrcode";

export interface QrCodeItem {
  id: string;
  destinationUrl: string;
  designConfiguration: unknown;
  status: "ACTIVE" | "DISABLED";
  createdAt: string;
  project: { title: string; slug: string | null; status: string };
}

export function QrCodeCard({ item, onDisable }: { item: QrCodeItem; onDisable: (id: string) => void }) {
  const [image, setImage] = useState("");
  const design = item.designConfiguration && typeof item.designConfiguration === "object" ? item.designConfiguration as Record<string, unknown> : {};
  const foreground = typeof design.foreground === "string" ? design.foreground : "#111111";
  const background = typeof design.background === "string" ? design.background : "#ffffff";

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(item.destinationUrl, { errorCorrectionLevel: "H", margin: 4, width: 512, color: { dark: foreground, light: background } })
      .then((dataUrl) => { if (!cancelled) setImage(dataUrl); });
    return () => { cancelled = true; };
  }, [background, foreground, item.destinationUrl]);

  async function downloadPng() {
    if (!image) return;
    const anchor = document.createElement("a");
    anchor.href = image;
    anchor.download = `mr-antt-${item.project.slug ?? item.id}.png`;
    anchor.click();
  }

  async function downloadSvg() {
    if (item.status !== "ACTIVE") return;
    const svg = await QRCode.toString(item.destinationUrl, { type: "svg", errorCorrectionLevel: "H", margin: 4, color: { dark: foreground, light: background } });
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `mr-antt-${item.project.slug ?? item.id}.svg`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function copyQr() {
    if (item.status !== "ACTIVE") return;
    if (!image || !navigator.clipboard?.write || typeof ClipboardItem === "undefined") return;
    const response = await fetch(image);
    const blob = await response.blob();
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  }

  async function share() {
    if (navigator.share) await navigator.share({ title: item.project.title, url: item.destinationUrl });
    else await navigator.clipboard.writeText(item.destinationUrl);
  }

  return <article className="rounded-lg border border-black/10 bg-white p-4">
    <div className="flex flex-wrap items-start gap-4">
      {image ? <Image src={image} unoptimized width={160} height={160} alt={`QR code for ${item.project.title}`} className={`h-40 w-40 border bg-white p-1 ${item.status === "DISABLED" ? "opacity-40" : ""}`} /> : <div className="h-40 w-40 animate-pulse bg-stone-100" aria-label="Loading QR image" />}
      <div className="min-w-0 flex-1 space-y-2">
        <h2 className="font-semibold">{item.project.title}</h2>
        <p className="break-all text-sm text-stone-700">{item.destinationUrl}</p>
        <p className="text-xs text-stone-600">Created {new Date(item.createdAt).toLocaleDateString()} · {item.status.toLowerCase()}</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <button className="rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={!image || item.status !== "ACTIVE"} onClick={() => void downloadPng()} type="button">Download PNG</button>
          <button className="rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={item.status !== "ACTIVE"} onClick={() => void downloadSvg()} type="button">Download SVG</button>
          <button className="rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={item.status !== "ACTIVE"} onClick={() => void navigator.clipboard.writeText(item.destinationUrl)} type="button">Copy URL</button>
          <button className="rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={!image || item.status !== "ACTIVE"} onClick={() => void copyQr()} type="button">Copy QR image</button>
          <button className="rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={item.status !== "ACTIVE"} onClick={() => void share()} type="button">Share</button>
          {item.status === "ACTIVE" ? <button className="rounded border border-red-300 px-3 py-2 text-sm text-red-800" onClick={() => onDisable(item.id)} type="button">Disable</button> : null}
        </div>
      </div>
    </div>
  </article>;
}
