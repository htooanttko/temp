import { z } from "zod";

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

export const templateContentSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    recipientName: z.string().trim().max(80),
    message: z.string().trim().min(1).max(5000),
    closingMessage: z.string().trim().max(800).optional(),
    buttonLabel: z.string().trim().min(1).max(80),
    imageUrl: mediaReference,
    musicUrl: mediaReference,
  })
  .strict();

export const templateThemeSchema = z
  .object({
    backgroundColor: z.string().regex(/^#[\da-fA-F]{6}$/),
    accentColor: z.string().regex(/^#[\da-fA-F]{6}$/),
    textColor: z.string().regex(/^#[\da-fA-F]{6}$/),
    fontFamily: z.enum(["system", "serif", "mono"]),
  })
  .strict();

export const stickerInstanceSchema = z.object({
  id: z.string().min(1).max(80),
  catalogId: z.string().min(1).max(80),
  label: z.string().min(1).max(60),
  emoji: z.string().min(1).max(16),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  size: z.number().int().min(16).max(80),
  rotation: z.number().int().min(-180).max(180),
});

export type TemplateContent = z.infer<typeof templateContentSchema>;
export type TemplateTheme = z.infer<typeof templateThemeSchema>;
export type StickerInstance = z.infer<typeof stickerInstanceSchema>;

export const defaultTemplateTheme: TemplateTheme = {
  backgroundColor: "#fff8f2",
  accentColor: "#a63a50",
  textColor: "#292524",
  fontFamily: "system",
};
