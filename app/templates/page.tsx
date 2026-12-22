import type { Metadata } from "next";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { TemplateCard } from "@/features/templates/components/TemplateCard";
import { templateRegistry } from "@/templates/registry";

export const metadata: Metadata = {
  title: "Templates | Mr. Antt",
  description: "Browse Gift and Apology website templates.",
};

export default function TemplatesPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:py-14">
        <div className="mb-8 max-w-2xl space-y-3">
          <h1 className="text-3xl font-bold tracking-tight">Choose a template</h1>
          <p className="leading-7 text-stone-700">Start with a simple structure, then make the words and details your own.</p>
        </div>
        <section className="grid gap-6 md:grid-cols-2" aria-label="Available templates">
          {templateRegistry.map((template) => <TemplateCard key={template.id} template={template} />)}
        </section>
      </main>
    </>
  );
}
