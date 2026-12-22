import { z } from "zod";

function luminance(hex: string): number {
  const channels = hex.slice(1).match(/.{2}/g)!.map((part) => parseInt(part, 16) / 255).map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function hasScannableContrast(foreground: string, background: string): boolean {
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05) >= 4.5;
}

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const qrDesignSchema = z.object({
  foreground: color.default("#111111"),
  background: color.default("#ffffff"),
}).strict().refine((design) => hasScannableContrast(design.foreground, design.background), {
  message: "Choose foreground and background colours with strong contrast for reliable scanning.",
});

export const generateQrSchema = z.object({
  projectId: z.string().min(1).max(64),
  design: qrDesignSchema.optional(),
}).strict();
