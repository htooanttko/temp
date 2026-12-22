import { z } from "zod";
import { stickerInstanceSchema } from "@/templates/shared/schema";
import { getTemplateBySlug } from "@/templates/registry";

export const projectSettingsSchema = z.object({
  stickers: z.array(stickerInstanceSchema).max(40).default([]),
}).strict();

export const createProjectInputSchema = z.object({
  templateSlug: z.string().min(1).max(80),
  templateVersion: z.number().int().positive(),
  title: z.string().trim().min(1).max(120),
  content: z.unknown(),
  theme: z.unknown(),
  settings: projectSettingsSchema.default({ stickers: [] }),
}).strict();

export const updateProjectInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  content: z.unknown(),
  theme: z.unknown(),
  settings: projectSettingsSchema.default({ stickers: [] }),
}).strict();

export class ProjectInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectInputError";
  }
}

export class ProjectTemplateUnavailableError extends Error {
  constructor() {
    super("The selected template version is not available.");
    this.name = "ProjectTemplateUnavailableError";
  }
}

export function parseProjectDocument(templateSlug: string, templateVersion: number, input: {
  content: unknown;
  theme: unknown;
  settings: unknown;
}) {
  const template = getTemplateBySlug(templateSlug, templateVersion);
  if (!template) throw new ProjectTemplateUnavailableError();

  const content = template.contentSchema.parse(input.content);
  const theme = template.themeSchema.parse(input.theme);
  const settings = projectSettingsSchema.parse(input.settings);
  return { template, content, theme, settings };
}
