import { z } from "zod";
import { stickerInstanceSchema, templateThemeSchema } from "@/templates/shared/schema";

const mediaReference = z.string().max(2048).refine(
  (value) => {
    if (!value) return true;
    if (value.startsWith("/") && !value.startsWith("//")) return true;
    try {
      return new URL(value).protocol === "https:";
    } catch {
      return false;
    }
  },
  "Media must use an HTTPS URL or a local absolute path.",
);

export const editorStickerSchema = stickerInstanceSchema;

export const editorDraftSchema = z.object({
  templateSlug: z.string().min(1).max(80),
  templateVersion: z.number().int().positive(),
  projectTitle: z.string().max(120),
  content: z.object({
    title: z.string().max(120),
    recipientName: z.string().max(80),
    message: z.string().max(5000),
    closingMessage: z.string().max(800).optional(),
    buttonLabel: z.string().max(80),
    imageUrl: mediaReference,
    musicUrl: mediaReference,
  }).strict(),
  theme: templateThemeSchema,
  stickers: z.array(editorStickerSchema).max(40),
  savedAt: z.string().datetime(),
});

export type EditorDraft = z.infer<typeof editorDraftSchema>;
export type EditorSticker = z.infer<typeof editorStickerSchema>;
