import GiftTemplate from "@/templates/gift/GiftTemplate";
import ApologyTemplate from "@/templates/apology/ApologyTemplate";
import {
  defaultTemplateTheme,
  templateContentSchema,
  templateThemeSchema,
} from "@/templates/shared/schema";
import type { TemplateDefinition, ParsedTemplateData } from "@/templates/shared/types";

const editableFields = [
  { name: "title", label: "Heading", type: "text", required: true },
  { name: "recipientName", label: "Recipient name", type: "text", required: false },
  { name: "message", label: "Message", type: "textarea", required: true },
  { name: "closingMessage", label: "Closing note", type: "textarea", required: false },
  { name: "buttonLabel", label: "Button label", type: "text", required: true },
  { name: "imageUrl", label: "Image", type: "image", required: false },
  { name: "musicUrl", label: "Music", type: "audio", required: false },
] as const satisfies TemplateDefinition["editableFields"];

export const templateRegistry = [
  {
    id: "gift-v1",
    slug: "gift",
    name: "Gift Website",
    category: "Celebration",
    description: "Make a small, personal page to celebrate someone special.",
    version: 1,
    isPremium: false,
    defaultContent: {
      title: "A little something for you",
      recipientName: "",
      message: "I wanted to make something just for you. I hope it brings a smile to your day.",
      closingMessage: undefined,
      buttonLabel: "Open your gift",
      imageUrl: "",
      musicUrl: "",
    },
    defaultTheme: { ...defaultTemplateTheme, backgroundColor: "#fff8f2", accentColor: "#a63a50" },
    contentSchema: templateContentSchema,
    themeSchema: templateThemeSchema,
    editableFields,
    Preview: GiftTemplate,
    Published: GiftTemplate,
  },
  {
    id: "apology-v1",
    slug: "apology",
    name: "Apology Website",
    category: "Personal",
    description: "Share a thoughtful apology in a quiet, personal space.",
    version: 1,
    isPremium: false,
    defaultContent: {
      title: "I owe you an apology",
      recipientName: "",
      message: "I am sorry for what happened. I understand that my actions hurt you, and I want to take responsibility.",
      closingMessage: undefined,
      buttonLabel: "Read my message",
      imageUrl: "",
      musicUrl: "",
    },
    defaultTheme: { ...defaultTemplateTheme, backgroundColor: "#f5f5f4", accentColor: "#476060" },
    contentSchema: templateContentSchema,
    themeSchema: templateThemeSchema,
    editableFields,
    Preview: ApologyTemplate,
    Published: ApologyTemplate,
  },
] satisfies readonly TemplateDefinition[];

const templatesByVersion = new Map(
  templateRegistry.map((template) => [`${template.slug}@${template.version}`, template]),
);

export function getTemplateBySlug(slug: string, version?: number): TemplateDefinition | undefined {
  if (version !== undefined) return templatesByVersion.get(`${slug}@${version}`);
  return templateRegistry.find((template) => template.slug === slug);
}

export function getTemplateRenderData(
  template: TemplateDefinition,
  content: unknown,
  theme: unknown,
): ParsedTemplateData {
  const parsedContent = template.contentSchema.safeParse(content);
  const parsedTheme = template.themeSchema.safeParse(theme);

  return {
    content: parsedContent.success ? parsedContent.data : template.defaultContent,
    theme: parsedTheme.success ? parsedTheme.data : template.defaultTheme,
    usedDefaults: !parsedContent.success || !parsedTheme.success,
  };
}
