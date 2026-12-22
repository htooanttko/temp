import type { ComponentType } from "react";
import type { z } from "zod";
import type { TemplateContent, TemplateTheme } from "./schema";

export interface EditableTemplateField {
  name: keyof TemplateContent;
  label: string;
  type: "text" | "textarea" | "image" | "audio";
  required: boolean;
}

export interface TemplateRendererProps {
  content: TemplateContent;
  theme: TemplateTheme;
}

export interface TemplateDefinition {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  version: number;
  isPremium: boolean;
  defaultContent: TemplateContent;
  defaultTheme: TemplateTheme;
  contentSchema: z.ZodType<TemplateContent>;
  themeSchema: z.ZodType<TemplateTheme>;
  editableFields: readonly EditableTemplateField[];
  Preview: ComponentType<TemplateRendererProps>;
  Published: ComponentType<TemplateRendererProps>;
}

export interface ParsedTemplateData {
  content: TemplateContent;
  theme: TemplateTheme;
  usedDefaults: boolean;
}
