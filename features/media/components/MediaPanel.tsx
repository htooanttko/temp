"use client";

import { useCallback, useState, type ChangeEvent } from "react";
import type { UseFormReturn } from "react-hook-form";
import type { TemplateContent } from "@/templates/shared/schema";

type MediaItem = {
  id: string;
  secureUrl: string;
  publicId: string;
  resourceType: "IMAGE" | "AUDIO";
  format: string;
  fileSize: string;
};
type MediaKind = "image" | "audio";

export function MediaPanel({
  projectId,
  form,
  onChange,
  onSet,
  onClear,
}: {
  projectId?: string;
  form: UseFormReturn<TemplateContent>;
  onChange: (field: keyof TemplateContent) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  onSet: (field: keyof TemplateContent, value: TemplateContent[keyof TemplateContent]) => void;
  onClear: (field: "imageUrl" | "musicUrl") => void;
}) {
  const { register, watch, setValue, formState: { errors } } = form;
  const imageUrl = watch("imageUrl");
  const musicUrl = watch("musicUrl");
  const [assets, setAssets] = useState<MediaItem[]>([]);
  const [uploadStatus, setUploadStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const reloadAssets = useCallback(async () => {
    if (!projectId) return;
    const response = await fetch(`/api/media?projectId=${encodeURIComponent(projectId)}`, { cache: "no-store" });
    const result: unknown = await response.json();
    if (!response.ok) throw new Error(readError(result, "Could not load project media."));
    if (result && typeof result === "object" && "data" in result && Array.isArray(result.data)) {
      setAssets(result.data.filter(isMediaItem));
    }
  }, [projectId]);

  const upload = async (kind: MediaKind, file?: File) => {
    if (!file) return;
    if (!projectId) {
      setUploadStatus("Save this draft first so the upload can be attached to its project.");
      return;
    }
    setBusy(true);
    setUploadStatus("Preparing secure upload…");
    try {
      const ticket = await postJson("/api/media/signature", {
        projectId,
        kind,
        mimeType: file.type,
        fileSize: file.size,
      });
      if (!isUploadTicket(ticket)) throw new Error("The upload signature response was invalid.");
      const body = new FormData();
      body.set("file", file);
      body.set("api_key", ticket.apiKey);
      body.set("timestamp", String(ticket.timestamp));
      body.set("signature", ticket.signature);
      body.set("public_id", ticket.publicId);
      body.set("allowed_formats", ticket.allowedFormats.join(","));
      body.set("overwrite", "false");
      setUploadStatus("Uploading directly to Cloudinary…");
      const cloudinaryResponse = await fetch(ticket.uploadUrl, { method: "POST", body });
      const cloudinaryResult: unknown = await cloudinaryResponse.json();
      if (!cloudinaryResponse.ok || !isCloudinaryUpload(cloudinaryResult)) {
        throw new Error(readError(cloudinaryResult, "Cloudinary upload failed."));
      }
      const complete = await postJson("/api/media/complete", {
        projectId,
        kind,
        publicId: cloudinaryResult.public_id,
        version: cloudinaryResult.version,
        signature: cloudinaryResult.signature,
      });
      if (!isMediaItem(complete)) throw new Error("The uploaded media could not be recorded.");
      const field = kind === "image" ? "imageUrl" : "musicUrl";
      onSet(field, complete.secureUrl);
      setValue(field, complete.secureUrl, { shouldDirty: true, shouldValidate: true });
      await reloadAssets();
      setUploadStatus("Upload complete.");
    } catch (error) {
      setUploadStatus(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  };

  const selectAsset = (asset: MediaItem) => {
    const field = asset.resourceType === "IMAGE" ? "imageUrl" : "musicUrl";
    onSet(field, asset.secureUrl);
    setValue(field, asset.secureUrl, { shouldDirty: true, shouldValidate: true });
  };

  const deleteAsset = async (asset: MediaItem) => {
    setBusy(true);
    try {
      const response = await fetch(`/api/media/${encodeURIComponent(asset.id)}`, { method: "DELETE" });
      if (!response.ok) {
        const result: unknown = await response.json().catch(() => null);
        throw new Error(readError(result, "Could not delete media."));
      }
      await reloadAssets();
      setUploadStatus("Unused media deleted.");
    } catch (error) {
      setUploadStatus(error instanceof Error ? error.message : "Could not delete media.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      <h2 className="text-sm font-semibold">Images and music</h2>
      <p className="text-xs leading-5 text-stone-600">Files upload directly to Cloudinary using a short-lived, project-scoped server signature.</p>
      <label className="block space-y-1 text-sm">Upload image<input accept="image/jpeg,image/png,image/webp,image/avif" className="w-full rounded border px-3 py-2 text-xs" disabled={!projectId || busy} onChange={(event) => { void upload("image", event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} type="file" /></label>
      <label className="block space-y-1 text-sm">Upload music<input accept="audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav,audio/webm" className="w-full rounded border px-3 py-2 text-xs" disabled={!projectId || busy} onChange={(event) => { void upload("audio", event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} type="file" /></label>
      {!projectId ? <p className="text-xs text-stone-600">Save this draft before uploading files.</p> : null}
      {projectId ? <button className="text-xs underline" disabled={busy} onClick={() => void reloadAssets().catch((error: unknown) => setUploadStatus(error instanceof Error ? error.message : "Could not load project media."))} type="button">Refresh project media</button> : null}
      <label className="block space-y-1 text-sm">Image URL<input className="w-full rounded border px-3 py-2" placeholder="https://…" {...register("imageUrl", { onChange: onChange("imageUrl") })} />{errors.imageUrl ? <span className="text-xs text-red-700">{errors.imageUrl.message}</span> : null}</label>
      {imageUrl ? <button className="text-xs text-red-700 underline" onClick={() => onClear("imageUrl")} type="button">Remove image from project</button> : null}
      <label className="block space-y-1 text-sm">Music URL<input className="w-full rounded border px-3 py-2" placeholder="https://…" {...register("musicUrl", { onChange: onChange("musicUrl") })} />{errors.musicUrl ? <span className="text-xs text-red-700">{errors.musicUrl.message}</span> : null}</label>
      {musicUrl ? <audio className="w-full" controls preload="none" src={musicUrl} /> : null}
      {musicUrl ? <button className="text-xs text-red-700 underline" onClick={() => onClear("musicUrl")} type="button">Remove music from project</button> : null}
      {assets.length > 0 ? (
        <div className="space-y-2 border-t pt-3">
          <h3 className="text-sm font-medium">Project media</h3>
          {assets.map((asset) => (
            <div className="flex items-center justify-between gap-2 rounded border p-2 text-xs" key={asset.id}>
              <span className="min-w-0 truncate">{asset.format.toUpperCase()} · {formatBytes(Number(asset.fileSize))}</span>
              <span className="flex shrink-0 gap-2">
                <button className="underline" disabled={busy} onClick={() => selectAsset(asset)} type="button">Use</button>
                <button className="text-red-700 underline" disabled={busy} onClick={() => void deleteAsset(asset)} type="button">Delete unused</button>
              </span>
            </div>
          ))}
        </div>
      ) : null}
      {uploadStatus ? <p aria-live="polite" className="text-xs text-stone-600" role="status">{uploadStatus}</p> : null}
    </section>
  );
}

async function postJson(path: string, body: unknown): Promise<unknown> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(readError(result, "Request failed."));
  return result && typeof result === "object" && "data" in result ? result.data : null;
}

function readError(value: unknown, fallback: string): string {
  return value && typeof value === "object" && "error" in value && typeof value.error === "string" ? value.error : fallback;
}

function isMediaItem(value: unknown): value is MediaItem {
  return Boolean(value && typeof value === "object" && "id" in value && typeof value.id === "string" && "secureUrl" in value && typeof value.secureUrl === "string" && "publicId" in value && typeof value.publicId === "string" && "resourceType" in value && (value.resourceType === "IMAGE" || value.resourceType === "AUDIO") && "format" in value && typeof value.format === "string" && "fileSize" in value && typeof value.fileSize === "string");
}

function isUploadTicket(value: unknown): value is {
  cloudName: string; apiKey: string; timestamp: number; signature: string; publicId: string; resourceType: "image" | "video"; allowedFormats: string[]; uploadUrl: string;
} {
  return Boolean(value && typeof value === "object" && "cloudName" in value && typeof value.cloudName === "string" && "apiKey" in value && typeof value.apiKey === "string" && "timestamp" in value && typeof value.timestamp === "number" && "signature" in value && typeof value.signature === "string" && "publicId" in value && typeof value.publicId === "string" && "resourceType" in value && (value.resourceType === "image" || value.resourceType === "video") && "allowedFormats" in value && Array.isArray(value.allowedFormats) && "uploadUrl" in value && typeof value.uploadUrl === "string");
}

function isCloudinaryUpload(value: unknown): value is { public_id: string; version: number; signature: string } {
  return Boolean(value && typeof value === "object" && "public_id" in value && typeof value.public_id === "string" && "version" in value && typeof value.version === "number" && "signature" in value && typeof value.signature === "string");
}

function formatBytes(bytes: number): string {
  return Number.isFinite(bytes) ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : "Unknown size";
}
