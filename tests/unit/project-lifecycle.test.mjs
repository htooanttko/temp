import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createProjectSlug } from "../../features/projects/services/project-slug.ts";
import {
  createGuestDraftCapability,
  guestProjectCookieName,
  hashGuestDraftCapability,
} from "../../features/projects/services/guest-draft-capability.ts";
import { createProjectInputSchema, parseProjectDocument } from "../../features/projects/schemas/project.ts";
import { getTemplateBySlug } from "../../templates/registry.ts";

describe("project lifecycle primitives", () => {
  it("creates safe readable slugs with unique suffixes", () => {
    assert.equal(createProjectSlug("  Mon amour! ", "fixed123"), "mon-amour-fixed123");
    assert.equal(createProjectSlug("你好", "unique"), "website-unique");
    assert.throws(() => guestProjectCookieName("bad/project"));
  });

  it("stores only a hash for a time-limited guest capability", () => {
    const now = new Date("2026-01-01T00:00:00.000Z");
    const capability = createGuestDraftCapability(now);
    assert.equal(capability.token.length > 40, true);
    assert.equal(capability.tokenHash, hashGuestDraftCapability(capability.token));
    assert.equal(capability.expiresAt.toISOString(), "2026-01-08T00:00:00.000Z");
  });

  it("validates draft data against its pinned template version", () => {
    const template = getTemplateBySlug("gift", 1);
    assert.ok(template);
    const input = {
      templateSlug: "gift",
      templateVersion: 1,
      title: "A gift page",
      content: template.defaultContent,
      theme: template.defaultTheme,
      settings: { stickers: [] },
    };
    assert.equal(createProjectInputSchema.safeParse(input).success, true);
    assert.equal(parseProjectDocument("gift", 1, input).template.slug, "gift");
    assert.throws(() => parseProjectDocument("gift", 1, { ...input, theme: { ...template.defaultTheme, textColor: "red" } }));
  });
});
