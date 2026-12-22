import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createEditorStore } from "../../features/editor/store/editor-store.ts";
import { getTemplateBySlug } from "../../templates/registry.ts";

const gift = getTemplateBySlug("gift");
assert.ok(gift);

describe("editor state and history", () => {
  it("updates template content and supports undo and redo", () => {
    const store = createEditorStore(gift);
    const initialTitle = store.getState().content.title;

    store.getState().updateContent("title", "A new heading");
    assert.equal(store.getState().content.title, "A new heading");
    assert.equal(store.getState().revision, 1);

    store.getState().undo();
    assert.equal(store.getState().content.title, initialTitle);
    store.getState().redo();
    assert.equal(store.getState().content.title, "A new heading");
  });

  it("adds and removes a template-defined optional text section", () => {
    const store = createEditorStore(gift);
    assert.equal(store.getState().content.closingMessage, undefined);
    store.getState().updateContent("closingMessage", "With love.");
    assert.equal(store.getState().content.closingMessage, "With love.");
    store.getState().updateContent("closingMessage", undefined);
    assert.equal(store.getState().content.closingMessage, undefined);
  });

  it("tracks sticker position, selection, order, and removal in history", () => {
    const store = createEditorStore(gift);
    store.getState().addSticker({ id: "heart-red", label: "Red heart", emoji: "❤️" });
    const firstId = store.getState().selectedStickerId;
    store.getState().addSticker({ id: "flower", label: "Flower", emoji: "🌷" });
    const secondId = store.getState().selectedStickerId;
    assert.ok(firstId);
    assert.ok(secondId);

    store.getState().updateSticker(firstId, { x: 18, y: 72, rotation: -25, size: 56 });
    assert.equal(store.getState().stickers[0].x, 18);
    store.getState().moveStickerLayer(firstId, 1);
    assert.equal(store.getState().stickers[0].id, secondId);
    store.getState().removeSticker(firstId);
    assert.equal(store.getState().stickers.length, 1);
    store.getState().undo();
    assert.equal(store.getState().stickers.length, 2);
  });

  it("restores a local draft snapshot and clears undo history", () => {
    const store = createEditorStore(gift);
    const snapshot = {
      templateSlug: "gift",
      templateVersion: 1,
      projectTitle: "Recovered draft",
      content: { ...gift.defaultContent, title: "Recovered" },
      theme: { ...gift.defaultTheme, accentColor: "#00aa55" },
      stickers: [],
    };

    store.getState().updateProjectTitle("Temporary change");
    store.getState().restoreSnapshot(snapshot);
    assert.equal(store.getState().projectTitle, "Recovered draft");
    assert.equal(store.getState().content.title, "Recovered");
    assert.equal(store.getState().past.length, 0);
    assert.equal(store.getState().revision, store.getState().savedRevision);
  });
});
