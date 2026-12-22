import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getTemplateBySlug,
  getTemplateRenderData,
  templateRegistry,
} from "../../templates/registry.ts";

describe("versioned template registry", () => {
  it("registers Gift and Apology with valid defaults and editable fields", () => {
    assert.deepEqual(templateRegistry.map((template) => template.slug), ["gift", "apology"]);

    for (const template of templateRegistry) {
      assert.ok(template.version >= 1);
      assert.equal(template.contentSchema.safeParse(template.defaultContent).success, true);
      assert.equal(template.themeSchema.safeParse(template.defaultTheme).success, true);
      assert.ok(template.editableFields.some((field) => field.name === "title"));
      assert.ok(template.editableFields.some((field) => field.name === "message"));
    }
  });

  it("resolves templates by slug and rejects unknown slugs", () => {
    assert.equal(getTemplateBySlug("gift")?.id, "gift-v1");
    assert.equal(getTemplateBySlug("apology")?.id, "apology-v1");
    assert.equal(getTemplateBySlug("gift", 1)?.id, "gift-v1");
    assert.equal(getTemplateBySlug("gift", 2), undefined);
    assert.equal(getTemplateBySlug("unknown"), undefined);
  });

  it("uses safe defaults if stored content or theme is malformed", () => {
    const gift = getTemplateBySlug("gift");
    assert.ok(gift);

    const rendered = getTemplateRenderData(gift, {
      title: "<script>alert(1)</script>",
      recipientName: "",
      message: "Hi",
      buttonLabel: "Open",
      imageUrl: "javascript:alert(1)",
      musicUrl: "",
    }, {
      backgroundColor: "url(javascript:alert(1))",
      accentColor: "#a63a50",
      textColor: "#292524",
      fontFamily: "system",
    });

    assert.equal(rendered.usedDefaults, true);
    assert.equal(rendered.content.title, gift.defaultContent.title);
    assert.equal(rendered.theme.backgroundColor, gift.defaultTheme.backgroundColor);
  });

  it("accepts HTTPS or local asset references and rejects unsafe media schemes", () => {
    const gift = getTemplateBySlug("gift");
    assert.ok(gift);

    assert.equal(gift.contentSchema.safeParse({
      ...gift.defaultContent,
      imageUrl: "https://media.example.test/photo.webp",
      musicUrl: "/uploads/song.mp3",
    }).success, true);
    assert.equal(gift.contentSchema.safeParse({
      ...gift.defaultContent,
      imageUrl: "javascript:alert(1)",
    }).success, false);
  });
});
