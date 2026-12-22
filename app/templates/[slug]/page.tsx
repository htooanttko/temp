import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { getTemplateBySlug, templateRegistry } from "@/templates/registry";

export function generateStaticParams() {
  return templateRegistry.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/templates/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const template = getTemplateBySlug(slug);
  return template
    ? { title: `${template.name} Preview | Mr. Antt`, description: template.description }
    : { title: "Template not found | Mr. Antt" };
}

export default async function TemplatePreviewPage({ params }: PageProps<"/templates/[slug]">) {
  const { slug } = await params;
  const template = getTemplateBySlug(slug);
  if (!template) notFound();

  const Preview = template.Preview;
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-stone-600">{template.category} · Version {template.version}</p>
            <h1 className="text-2xl font-bold">{template.name}</h1>
          </div>
          <div className="flex gap-2">
            <Link className="rounded-md border border-black/20 px-4 py-2 text-sm" href="/templates">Back to templates</Link>
            <Link className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white" href={`/editor/new/${template.slug}`}>Use this template</Link>
          </div>
        </div>
        <div className="overflow-hidden rounded-xl border border-black/10">
          <Preview content={template.defaultContent} theme={template.defaultTheme} />
        </div>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-stone-700">{template.description}</p>
      </main>
    </>
  );
}
