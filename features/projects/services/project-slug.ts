import { randomBytes } from "node:crypto";

export function createProjectSlug(title: string, suffix = randomBytes(5).toString("hex")): string {
  const base = title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48)
    .replace(/-$/g, "");
  return `${base || "website"}-${suffix}`;
}
