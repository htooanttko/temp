export function toProjectView(project: {
  id: string;
  title: string;
  slug: string | null;
  status: string;
  templateVersion: number;
  content: unknown;
  theme: unknown;
  settings: unknown;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  template: { slug: string };
}) {
  return {
    id: project.id,
    title: project.title,
    slug: project.slug,
    status: project.status,
    templateSlug: project.template.slug,
    templateVersion: project.templateVersion,
    content: project.content,
    theme: project.theme,
    settings: project.settings,
    publishedAt: project.publishedAt,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}
