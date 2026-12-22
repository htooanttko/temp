import { notFound } from "next/navigation";
import { EditorWorkspace } from "@/features/editor/components/EditorWorkspace";
import { getTemplateBySlug, templateRegistry } from "@/templates/registry";

export function generateStaticParams() {
  return templateRegistry.map(({ slug }) => ({ templateSlug: slug }));
}

export default async function NewEditorPage({ params }: PageProps<"/editor/new/[templateSlug]">) {
  const { templateSlug } = await params;
  if (!getTemplateBySlug(templateSlug)) notFound();
  return <EditorWorkspace templateSlug={templateSlug} />;
}
