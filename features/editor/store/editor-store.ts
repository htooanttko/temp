import { createStore, type StoreApi } from "zustand/vanilla";
import type { TemplateDefinition } from "@/templates/shared/types";
import type { TemplateContent, TemplateTheme } from "@/templates/shared/schema";
import type { StickerCatalogItem } from "@/features/editor/data/stickers";
import type { EditorSticker } from "@/features/editor/schemas/editor-draft";

export interface EditorSnapshot {
  templateSlug: string;
  templateVersion: number;
  projectTitle: string;
  content: TemplateContent;
  theme: TemplateTheme;
  stickers: EditorSticker[];
}

interface EditorState extends EditorSnapshot {
  past: EditorSnapshot[];
  future: EditorSnapshot[];
  revision: number;
  savedRevision: number;
  activePanel: "content" | "stickers" | "media" | "appearance";
  previewMode: "desktop" | "mobile";
  selectedStickerId: string | null;
  updateProjectTitle: (title: string) => void;
  updateContent: (field: keyof TemplateContent, value: TemplateContent[keyof TemplateContent]) => void;
  updateTheme: <Field extends keyof TemplateTheme>(field: Field, value: TemplateTheme[Field]) => void;
  addSticker: (sticker: StickerCatalogItem) => void;
  updateSticker: (id: string, update: Partial<Pick<EditorSticker, "x" | "y" | "size" | "rotation">>) => void;
  removeSticker: (id: string) => void;
  moveStickerLayer: (id: string, direction: -1 | 1) => void;
  selectSticker: (id: string | null) => void;
  setActivePanel: (panel: EditorState["activePanel"]) => void;
  setPreviewMode: (mode: EditorState["previewMode"]) => void;
  restoreSnapshot: (snapshot: EditorSnapshot) => void;
  markSaved: (revision?: number) => void;
  undo: () => void;
  redo: () => void;
}

const HISTORY_LIMIT = 50;

function takeSnapshot(state: EditorState): EditorSnapshot {
  return {
    templateSlug: state.templateSlug,
    templateVersion: state.templateVersion,
    projectTitle: state.projectTitle,
    content: state.content,
    theme: state.theme,
    stickers: state.stickers,
  };
}

export function createEditorStore(template: TemplateDefinition, initial?: Partial<EditorSnapshot>): StoreApi<EditorState> {
  return createStore<EditorState>()((set, get) => {
    const commit = (update: Partial<EditorSnapshot>) => {
      const current = get();
      set({
        ...update,
        past: [...current.past, takeSnapshot(current)].slice(-HISTORY_LIMIT),
        future: [],
        revision: current.revision + 1,
      });
    };

    return {
      templateSlug: template.slug,
      templateVersion: template.version,
      projectTitle: initial?.projectTitle ?? "Untitled website",
      content: initial?.content ?? { ...template.defaultContent },
      theme: initial?.theme ?? { ...template.defaultTheme },
      stickers: initial?.stickers ?? [],
      past: [],
      future: [],
      revision: 0,
      savedRevision: 0,
      activePanel: "content",
      previewMode: "desktop",
      selectedStickerId: null,
      updateProjectTitle: (projectTitle) => {
        if (projectTitle === get().projectTitle) return;
        commit({ projectTitle: projectTitle.slice(0, 120) });
      },
      updateContent: (field, value) => {
        const current = get();
        if (value === current.content[field]) return;
        commit({ content: { ...current.content, [field]: value } });
      },
      updateTheme: (field, value) => {
        const current = get();
        if (value === current.theme[field]) return;
        commit({ theme: { ...current.theme, [field]: value } });
      },
      addSticker: (sticker) => {
        const current = get();
        if (current.stickers.length >= 40) return;
        const next: EditorSticker = {
          id: crypto.randomUUID(),
          catalogId: sticker.id,
          label: sticker.label,
          emoji: sticker.emoji,
          x: 50,
          y: 30,
          size: 40,
          rotation: 0,
        };
        commit({ stickers: [...current.stickers, next] });
        set({ selectedStickerId: next.id });
      },
      updateSticker: (id, update) => {
        const current = get();
        const exists = current.stickers.some((sticker) => sticker.id === id);
        if (!exists) return;
        commit({
          stickers: current.stickers.map((sticker) =>
            sticker.id === id ? { ...sticker, ...update } : sticker,
          ),
        });
      },
      removeSticker: (id) => {
        const current = get();
        if (!current.stickers.some((sticker) => sticker.id === id)) return;
        commit({ stickers: current.stickers.filter((sticker) => sticker.id !== id) });
        set({ selectedStickerId: current.selectedStickerId === id ? null : current.selectedStickerId });
      },
      moveStickerLayer: (id, direction) => {
        const current = get();
        const index = current.stickers.findIndex((sticker) => sticker.id === id);
        const target = index + direction;
        if (index < 0 || target < 0 || target >= current.stickers.length) return;
        const stickers = [...current.stickers];
        [stickers[index], stickers[target]] = [stickers[target], stickers[index]];
        commit({ stickers });
      },
      selectSticker: (selectedStickerId) => set({ selectedStickerId }),
      setActivePanel: (activePanel) => set({ activePanel }),
      setPreviewMode: (previewMode) => set({ previewMode }),
      restoreSnapshot: (snapshot) =>
        set({
          ...snapshot,
          past: [],
          future: [],
          revision: 0,
          savedRevision: 0,
          selectedStickerId: null,
        }),
      markSaved: (revision) => set({ savedRevision: revision ?? get().revision }),
      undo: () => {
        const current = get();
        if (current.past.length === 0) return;
        const previous = current.past.at(-1);
        if (!previous) return;
        set({
          ...previous,
          past: current.past.slice(0, -1),
          future: [takeSnapshot(current), ...current.future],
          revision: current.revision + 1,
        });
      },
      redo: () => {
        const current = get();
        const next = current.future[0];
        if (!next) return;
        set({
          ...next,
          past: [...current.past, takeSnapshot(current)].slice(-HISTORY_LIMIT),
          future: current.future.slice(1),
          revision: current.revision + 1,
        });
      },
    };
  });
}

export type { EditorState };
