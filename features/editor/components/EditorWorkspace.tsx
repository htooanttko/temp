"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ChangeEvent, type ReactNode } from "react";
import { useForm, type Resolver, type UseFormReturn } from "react-hook-form";
import { useStore } from "zustand";
import type { z } from "zod";
import { createEditorStore, type EditorSnapshot, type EditorState } from "@/features/editor/store/editor-store";
import { editorDraftSchema, type EditorDraft } from "@/features/editor/schemas/editor-draft";
import { stickerCategories } from "@/features/editor/data/stickers";
import { getTemplateBySlug } from "@/templates/registry";
import type { TemplateContent } from "@/templates/shared/schema";
import { MediaPanel } from "@/features/media/components/MediaPanel";
import type { StoreApi } from "zustand/vanilla";

const EditorStoreContext = createContext<StoreApi<EditorState> | null>(null);

function EditorStoreProvider({ template, initialSnapshot, children }: { template: NonNullable<ReturnType<typeof getTemplateBySlug>>; initialSnapshot?: Partial<EditorSnapshot>; children: ReactNode }) {
  const [store] = useState(() => createEditorStore(template, initialSnapshot));
  return <EditorStoreContext.Provider value={store}>{children}</EditorStoreContext.Provider>;
}

function useEditorStore<Selected>(selector: (state: EditorState) => Selected): Selected {
  const store = useContext(EditorStoreContext);
  if (!store) throw new Error("Editor controls must be rendered inside EditorStoreProvider.");
  return useStore(store, selector);
}

export function EditorWorkspace({ templateSlug, projectId, initialSnapshot, initialStatus }: { templateSlug: string; projectId?: string; initialSnapshot?: Partial<EditorSnapshot>; initialStatus?: string }) {
  const template = getTemplateBySlug(templateSlug);
  if (!template) return <main className="p-8">That template is not available.</main>;

  return (
    <EditorStoreProvider template={template} initialSnapshot={initialSnapshot}>
      <EditorShell template={template} projectId={projectId} initialStatus={initialStatus} initialSnapshot={initialSnapshot} />
    </EditorStoreProvider>
  );
}

function EditorShell({ template, projectId, initialStatus, initialSnapshot }: { template: NonNullable<ReturnType<typeof getTemplateBySlug>>; projectId?: string; initialStatus?: string; initialSnapshot?: Partial<EditorSnapshot> }) {
  const router = useRouter();
  const content = useEditorStore((state) => state.content);
  const theme = useEditorStore((state) => state.theme);
  const stickers = useEditorStore((state) => state.stickers);
  const projectTitle = useEditorStore((state) => state.projectTitle);
  const revision = useEditorStore((state) => state.revision);
  const savedRevision = useEditorStore((state) => state.savedRevision);
  const past = useEditorStore((state) => state.past);
  const future = useEditorStore((state) => state.future);
  const activePanel = useEditorStore((state) => state.activePanel);
  const previewMode = useEditorStore((state) => state.previewMode);
  const selectedStickerId = useEditorStore((state) => state.selectedStickerId);
  const contextStore = useContext(EditorStoreContext);
  if (!contextStore) throw new Error("Editor store was not initialized.");
  const store = contextStore;

  const [restored, setRestored] = useState(false);
  const [saveStatus, setSaveStatus] = useState("Checking this browser for a saved draft…");
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [currentProjectId, setCurrentProjectId] = useState(projectId);
  const [projectStatus, setProjectStatus] = useState(initialStatus ?? "DRAFT");
  const [saving, setSaving] = useState(false);
  const form = useForm<TemplateContent>({
    resolver: zodResolver(
      template.contentSchema as z.ZodType<TemplateContent, TemplateContent>,
    ) as Resolver<TemplateContent>,
    defaultValues: initialSnapshot?.content ?? template.defaultContent,
    mode: "onSubmit",
  });

  const storageKey = `mr-antt:editor:${template.slug}@${template.version}`;

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const rawDraft = currentProjectId ? null : window.localStorage.getItem(storageKey);
        if (rawDraft) {
          let decoded: unknown;
          try {
            decoded = JSON.parse(rawDraft);
          } catch {
            setSaveStatus("A saved browser draft could not be restored because its data is invalid.");
            return;
          }
          const parsed = editorDraftSchema.safeParse(decoded);
          if (parsed.success && parsed.data.templateSlug === template.slug && parsed.data.templateVersion === template.version) {
            const snapshot: EditorSnapshot = {
              templateSlug: parsed.data.templateSlug,
              templateVersion: parsed.data.templateVersion,
              projectTitle: parsed.data.projectTitle,
              content: parsed.data.content,
              theme: parsed.data.theme,
              stickers: parsed.data.stickers,
            };
            store.getState().restoreSnapshot(snapshot);
            form.reset(parsed.data.content);
            setSaveStatus("Recovered a draft saved in this browser.");
          } else {
            setSaveStatus("A saved browser draft could not be restored because its data is invalid.");
          }
        } else {
          setSaveStatus(currentProjectId ? "Loaded saved project." : "This draft is saved only when you save it to this browser.");
        }
      } catch {
        setStorageAvailable(false);
        setSaveStatus("Browser storage is unavailable. Keep this tab open to retain your changes.");
      } finally {
        setRestored(true);
      }
    });
    return () => { cancelled = true; };
  }, [currentProjectId, form, storageKey, store, template.slug, template.version]);

  const persistDraft = useCallback((): boolean => {
    const state = store.getState();
    const draft: EditorDraft = {
      templateSlug: state.templateSlug,
      templateVersion: state.templateVersion,
      projectTitle: state.projectTitle,
      content: state.content,
      theme: state.theme,
      stickers: state.stickers,
      savedAt: new Date().toISOString(),
    };
    const parsed = editorDraftSchema.safeParse(draft);
    if (!parsed.success) {
      setSaveStatus("Check the media URLs and sticker settings before saving.");
      return false;
    }

    try {
      window.localStorage.setItem(storageKey, JSON.stringify(parsed.data));
      store.getState().markSaved();
      setSaveStatus("Saved in this browser.");
      return true;
    } catch {
      setStorageAvailable(false);
      setSaveStatus("Could not save to browser storage. Keep this tab open and try again.");
      return false;
    }
  }, [setSaveStatus, setStorageAvailable, storageKey, store]);

  useEffect(() => {
    if (!restored || !storageAvailable || currentProjectId || revision === savedRevision) return;
    const timer = window.setTimeout(() => {
      setSaveStatus("Saving draft…");
      persistDraft();
    }, 700);
    return () => window.clearTimeout(timer);
  }, [currentProjectId, persistDraft, revision, restored, savedRevision, storageAvailable]);

  const persistServerDraft = useCallback(async () => {
    const state = store.getState();
    const savedRevisionAtRequest = state.revision;
    const payload = {
      title: state.projectTitle,
      content: state.content,
      theme: state.theme,
      settings: { stickers: state.stickers },
    };
    const response = await fetch(currentProjectId ? `/api/projects/${currentProjectId}` : "/api/projects", {
      method: currentProjectId ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(currentProjectId ? payload : { ...payload, templateSlug: state.templateSlug, templateVersion: state.templateVersion }),
    });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok || !result || typeof result !== "object" || !("data" in result) || !result.data || typeof result.data !== "object" || !("id" in result.data)) {
      throw new Error(result && typeof result === "object" && "error" in result && typeof result.error === "string" ? result.error : "Could not save this project.");
    }
    const savedId = String(result.data.id);
    setCurrentProjectId(savedId);
    if (!currentProjectId) router.replace(`/editor/${savedId}`);
    setProjectStatus("status" in result.data && typeof result.data.status === "string" ? result.data.status : projectStatus);
    store.getState().markSaved(savedRevisionAtRequest);
    setSaveStatus("Saved to your account.");
  }, [currentProjectId, projectStatus, router, store]);

  useEffect(() => {
    if (!restored || !currentProjectId || revision === savedRevision) return;
    const timer = window.setTimeout(() => {
      setSaveStatus("Saving to your account…");
      void persistServerDraft().catch((error: unknown) => {
        setSaveStatus(error instanceof Error ? error.message : "Could not save to your account.");
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [currentProjectId, persistServerDraft, revision, restored, savedRevision]);

  const Preview = template.Preview;
  const updateContent = store.getState().updateContent;
  const undo = () => {
    store.getState().undo();
    form.reset(store.getState().content);
  };
  const redo = () => {
    store.getState().redo();
    form.reset(store.getState().content);
  };
  const changeContent = (field: keyof TemplateContent) =>
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => updateContent(field, event.currentTarget.value);
  const clearContent = (field: "imageUrl" | "musicUrl") => {
    updateContent(field, "");
    form.setValue(field, "", { shouldValidate: true });
  };
  const setContent = (field: keyof TemplateContent, value: TemplateContent[keyof TemplateContent]) =>
    store.getState().updateContent(field, value);
  const saveWithValidation = form.handleSubmit(async () => {
    persistDraft();
    setSaving(true);
    try { await persistServerDraft(); }
    catch (error) { setSaveStatus(error instanceof Error ? error.message : "Could not save to your account."); }
    finally { setSaving(false); }
  });

  const publishProject = async () => {
    if (!currentProjectId) {
      setSaveStatus("Save this draft first, then publish it.");
      return;
    }
    setSaving(true);
    try {
      await persistServerDraft();
      const response = await fetch(`/api/publish/${currentProjectId}`, { method: "POST" });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(result && typeof result === "object" && "error" in result ? String(result.error) : "Could not publish website.");
      setProjectStatus("PUBLISHED");
      setSaveStatus("Website published.");
    } catch (error) { setSaveStatus(error instanceof Error ? error.message : "Could not publish website."); }
    finally { setSaving(false); }
  };

  const unpublishProject = async () => {
    if (!currentProjectId) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/unpublish/${currentProjectId}`, { method: "POST" });
      if (!response.ok) throw new Error("Could not unpublish website.");
      setProjectStatus("DRAFT");
      setSaveStatus("Website unpublished. Its public URL is reserved.");
    } catch (error) { setSaveStatus(error instanceof Error ? error.message : "Could not unpublish website."); }
    finally { setSaving(false); }
  };

  return (
    <main className="min-h-screen bg-stone-100 text-stone-950">
      <header className="sticky top-0 z-20 border-b border-black/10 bg-white">
        <div className="flex min-h-16 flex-wrap items-center gap-3 px-4 py-2">
          <Link href="/templates" className="font-semibold">Mr. Antt</Link>
          <span aria-hidden="true" className="text-stone-400">/</span>
          <input
            aria-label="Project title"
            className="min-w-32 flex-1 rounded border border-transparent px-2 py-1 font-medium hover:border-black/20 focus:border-black/40 focus:outline-none"
            maxLength={120}
            value={projectTitle}
            onChange={(event) => store.getState().updateProjectTitle(event.currentTarget.value)}
          />
          <span className="min-w-48 text-xs text-stone-600" role="status" aria-live="polite">{saveStatus}</span>
          <div className="flex items-center gap-1">
            <button className="rounded border px-3 py-2 text-sm disabled:opacity-40" disabled={past.length === 0} onClick={undo} type="button">Undo</button>
            <button className="rounded border px-3 py-2 text-sm disabled:opacity-40" disabled={future.length === 0} onClick={redo} type="button">Redo</button>
          </div>
          <div className="flex items-center gap-1" aria-label="Preview size">
            <button className={`rounded border px-3 py-2 text-sm ${previewMode === "desktop" ? "bg-stone-900 text-white" : ""}`} onClick={() => store.getState().setPreviewMode("desktop")} type="button">Desktop</button>
            <button className={`rounded border px-3 py-2 text-sm ${previewMode === "mobile" ? "bg-stone-900 text-white" : ""}`} onClick={() => store.getState().setPreviewMode("mobile")} type="button">Mobile</button>
          </div>
          <button className="rounded bg-stone-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={saving} onClick={() => void saveWithValidation()} type="button">{saving ? "Saving…" : "Save draft"}</button>
          {projectStatus === "PUBLISHED" ? <button className="rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={saving} onClick={() => void unpublishProject()} type="button">Unpublish</button> : <button className="rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={saving || !currentProjectId} onClick={() => void publishProject()} type="button">Publish</button>}
          {projectStatus === "PUBLISHED" && currentProjectId ? <Link className="rounded border px-3 py-2 text-sm" href={`/qr?projectId=${encodeURIComponent(currentProjectId)}`}>QR code</Link> : null}
        </div>
      </header>

      <div className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-[280px_minmax(0,1fr)_240px]">
        <aside className="border-b border-black/10 bg-white lg:border-b-0 lg:border-r" aria-label="Editor controls">
          <nav className="grid grid-cols-4 border-b border-black/10" aria-label="Editor sections">
            {([
              ["content", "Content"],
              ["stickers", "Stickers"],
              ["media", "Media"],
              ["appearance", "Style"],
            ] as const).map(([id, label]) => (
              <button
                aria-current={activePanel === id ? "page" : undefined}
                className={`border-b-2 px-2 py-3 text-xs font-medium ${activePanel === id ? "border-stone-900" : "border-transparent text-stone-600"}`}
                key={id}
                onClick={() => store.getState().setActivePanel(id)}
                type="button"
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="max-h-[70vh] overflow-y-auto p-4 lg:max-h-[calc(100vh-4rem)]">
            {activePanel === "content" ? <ContentPanel form={form} onChange={changeContent} onSet={setContent} /> : null}
            {activePanel === "stickers" ? <StickerPanel /> : null}
            {activePanel === "media" ? <MediaPanel projectId={currentProjectId} form={form} onChange={changeContent} onSet={setContent} onClear={clearContent} /> : null}
            {activePanel === "appearance" ? <AppearancePanel /> : null}
          </div>
        </aside>

        <section className="min-w-0 px-3 py-5 sm:px-6" aria-label="Live preview">
          <div className="mx-auto mb-3 flex max-w-5xl items-center justify-between text-xs text-stone-600">
            <span>Live preview · {template.name} v{template.version}</span>
            <span>{previewMode === "mobile" ? "390 px" : "Desktop width"}</span>
          </div>
          <div className={`relative mx-auto overflow-hidden rounded-xl border border-black/10 bg-white shadow-sm transition-[max-width] ${previewMode === "mobile" ? "max-w-[390px]" : "max-w-5xl"}`}>
            <Preview content={content} theme={theme} />
            {stickers.map((sticker, layer) => (
              <button
                aria-label={`${sticker.label} sticker`}
                aria-pressed={selectedStickerId === sticker.id}
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded p-1 text-shadow-sm ${selectedStickerId === sticker.id ? "ring-2 ring-stone-900" : ""}`}
                key={sticker.id}
                onClick={() => {
                  store.getState().selectSticker(sticker.id);
                  store.getState().setActivePanel("stickers");
                }}
                style={{ left: `${sticker.x}%`, top: `${sticker.y}%`, fontSize: `${sticker.size}px`, transform: `translate(-50%, -50%) rotate(${sticker.rotation}deg)`, zIndex: layer + 2 }}
                type="button"
              >
                {sticker.emoji}
              </button>
            ))}
          </div>
        </section>

        <aside className="border-t border-black/10 bg-white p-4 lg:border-l lg:border-t-0" aria-label="Project settings">
          <h2 className="text-sm font-semibold">Project settings</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div><dt className="text-xs text-stone-500">Template</dt><dd>{template.name} · v{template.version}</dd></div>
            <div><dt className="text-xs text-stone-500">Save location</dt><dd>{currentProjectId ? "Account or secure guest draft" : "Current browser"}</dd></div>
            <div><dt className="text-xs text-stone-500">Changes</dt><dd>{revision === savedRevision ? "Saved" : "Not saved yet"}</dd></div>
          </dl>
          <p className="mt-5 text-xs leading-5 text-stone-600">Guest drafts use a private browser capability. Sign in before publishing. The public URL remains stable when you edit or unpublish this project.</p>
        </aside>
      </div>
    </main>
  );
}

function ContentPanel({ form, onChange, onSet }: { form: UseFormReturn<TemplateContent>; onChange: (field: keyof TemplateContent) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void; onSet: (field: keyof TemplateContent, value: TemplateContent[keyof TemplateContent]) => void }) {
  const { register, watch, unregister, setValue, formState: { errors } } = form;
  const closingMessage = watch("closingMessage");
  return (
    <form className="space-y-4" noValidate onSubmit={(event) => event.preventDefault()}>
      <h2 className="text-sm font-semibold">Page content</h2>
      <label className="block space-y-1 text-sm">Heading<input className="w-full rounded border px-3 py-2" maxLength={120} {...register("title", { onChange: onChange("title") })} />{errors.title ? <span className="text-xs text-red-700">{errors.title.message}</span> : null}</label>
      <label className="block space-y-1 text-sm">Recipient name<input className="w-full rounded border px-3 py-2" maxLength={80} {...register("recipientName", { onChange: onChange("recipientName") })} /></label>
      <label className="block space-y-1 text-sm">Message<textarea className="min-h-40 w-full rounded border px-3 py-2" maxLength={5000} {...register("message", { onChange: onChange("message") })} />{errors.message ? <span className="text-xs text-red-700">{errors.message.message}</span> : null}</label>
      <label className="block space-y-1 text-sm">Button label<input className="w-full rounded border px-3 py-2" maxLength={80} {...register("buttonLabel", { onChange: onChange("buttonLabel") })} /></label>
      {closingMessage === undefined ? (
        <button className="rounded border px-3 py-2 text-sm" onClick={() => { onSet("closingMessage", ""); setValue("closingMessage", "", { shouldDirty: true }); }} type="button">Add closing note</button>
      ) : (
        <div className="space-y-2">
          <label className="block space-y-1 text-sm">Closing note<textarea className="min-h-24 w-full rounded border px-3 py-2" maxLength={800} {...register("closingMessage", { onChange: onChange("closingMessage") })} />{errors.closingMessage ? <span className="text-xs text-red-700">{errors.closingMessage.message}</span> : null}</label>
          <button className="text-xs text-red-700 underline" onClick={() => { unregister("closingMessage"); onSet("closingMessage", undefined); }} type="button">Remove closing note</button>
        </div>
      )}
    </form>
  );
}

function StickerPanel() {
  const stickers = useEditorStore((state) => state.stickers);
  const selectedId = useEditorStore((state) => state.selectedStickerId);
  const addSticker = useEditorStore((state) => state.addSticker);
  const updateSticker = useEditorStore((state) => state.updateSticker);
  const removeSticker = useEditorStore((state) => state.removeSticker);
  const moveStickerLayer = useEditorStore((state) => state.moveStickerLayer);
  const selectSticker = useEditorStore((state) => state.selectSticker);
  const selected = stickers.find((sticker) => sticker.id === selectedId);
  return (
    <section className="space-y-5">
      <div className="space-y-4">
        <h2 className="text-sm font-semibold">Sticker library</h2>
        {stickerCategories.map((category) => (
          <div className="space-y-2" key={category.id}>
            <h3 className="text-xs font-medium text-stone-600">{category.label}</h3>
            <div className="flex flex-wrap gap-2">
              {category.stickers.map((sticker) => (
                <button aria-label={`Add ${sticker.label} sticker`} className="rounded border px-3 py-2 text-xl hover:bg-stone-100" key={sticker.id} onClick={() => addSticker(sticker)} type="button">{sticker.emoji}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {selected ? (
        <div className="space-y-3 border-t pt-4">
          <h3 className="text-sm font-semibold">Selected: {selected.label}</h3>
          <RangeControl label="Horizontal position" min={0} max={100} value={selected.x} onChange={(value) => updateSticker(selected.id, { x: value })} />
          <RangeControl label="Vertical position" min={0} max={100} value={selected.y} onChange={(value) => updateSticker(selected.id, { y: value })} />
          <RangeControl label="Size" min={16} max={80} value={selected.size} onChange={(value) => updateSticker(selected.id, { size: value })} />
          <RangeControl label="Rotation" min={-180} max={180} value={selected.rotation} onChange={(value) => updateSticker(selected.id, { rotation: value })} />
          <div className="flex gap-2">
            <button className="rounded border px-2 py-1 text-xs" onClick={() => moveStickerLayer(selected.id, -1)} type="button">Send backward</button>
            <button className="rounded border px-2 py-1 text-xs" onClick={() => moveStickerLayer(selected.id, 1)} type="button">Bring forward</button>
            <button className="rounded border px-2 py-1 text-xs text-red-700" onClick={() => removeSticker(selected.id)} type="button">Remove</button>
          </div>
        </div>
      ) : stickers.length > 0 ? <p className="text-xs text-stone-600">Select a sticker in the preview to edit it.</p> : null}
      {stickers.length > 0 ? <ul className="space-y-1 border-t pt-3 text-xs">{stickers.map((sticker, index) => <li key={sticker.id}><button className="text-left" onClick={() => selectSticker(sticker.id)} type="button">Layer {index + 1}: {sticker.emoji} {sticker.label}</button></li>)}</ul> : null}
    </section>
  );
}

function AppearancePanel() {
  const theme = useEditorStore((state) => state.theme);
  const updateTheme = useEditorStore((state) => state.updateTheme);
  return (
    <section className="space-y-4">
      <h2 className="text-sm font-semibold">Appearance</h2>
      <ColorControl label="Background" value={theme.backgroundColor} onChange={(value) => updateTheme("backgroundColor", value)} />
      <ColorControl label="Accent" value={theme.accentColor} onChange={(value) => updateTheme("accentColor", value)} />
      <ColorControl label="Text" value={theme.textColor} onChange={(value) => updateTheme("textColor", value)} />
      <label className="block space-y-1 text-sm">Font<select className="w-full rounded border px-3 py-2" value={theme.fontFamily} onChange={(event) => updateTheme("fontFamily", event.currentTarget.value as typeof theme.fontFamily)}><option value="system">System</option><option value="serif">Serif</option><option value="mono">Monospace</option></select></label>
    </section>
  );
}

function ColorControl({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="flex items-center justify-between gap-3 text-sm">{label}<input aria-label={`${label} color`} className="h-9 w-14 rounded border p-1" type="color" value={value} onChange={(event) => onChange(event.currentTarget.value)} /></label>;
}

function RangeControl({ label, min, max, value, onChange }: { label: string; min: number; max: number; value: number; onChange: (value: number) => void }) {
  return <label className="block space-y-1 text-xs">{label} · {value}<input aria-label={label} className="w-full" type="range" min={min} max={max} value={value} onChange={(event) => onChange(Number(event.currentTarget.value))} /></label>;
}
