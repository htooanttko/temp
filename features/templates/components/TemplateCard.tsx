import Link from "next/link";
import type { TemplateDefinition } from "@/templates/shared/types";

export function TemplateCard({ template }: { template: TemplateDefinition }) {
  const Preview = template.Preview;

  return (
    <article className="overflow-hidden rounded-xl border border-black/10 bg-white">
      <div className="pointer-events-none max-h-64 overflow-hidden border-b border-black/10" aria-hidden="true">
        <Preview content={template.defaultContent} theme={template.defaultTheme} />
      </div>
      <div className="space-y-3 p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-stone-500">{template.category}</p>
            <h2 className="mt-1 text-xl font-semibold">{template.name}</h2>
          </div>
          <span className="rounded-full border border-black/10 px-2.5 py-1 text-xs">
            {template.isPremium ? "Premium" : "Basic"}
          </span>
        </div>
        <p className="text-sm leading-6 text-stone-700">{template.description}</p>
        <Link className="inline-flex rounded-md border border-black/20 px-4 py-2 text-sm font-medium" href={`/templates/${template.slug}`}>
          Preview template
        </Link>
      </div>
    </article>
  );
}
