import type { CSSProperties } from "react";
import { TemplateAudio, TemplateImage } from "@/templates/shared/TemplateMedia";
import type { TemplateRendererProps } from "@/templates/shared/types";

function ApologyTemplate({ content, theme }: TemplateRendererProps) {
  const style = {
    backgroundColor: theme.backgroundColor,
    color: theme.textColor,
    fontFamily:
      theme.fontFamily === "serif"
        ? "Georgia, serif"
        : theme.fontFamily === "mono"
          ? "ui-monospace, SFMono-Regular, monospace"
          : "inherit",
  } as CSSProperties;

  return (
    <main className="min-h-[70vh] px-5 py-12 sm:py-20" style={style}>
      <article className="mx-auto flex max-w-3xl flex-col gap-8">
        <header className="space-y-5 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.18em]" style={{ color: theme.accentColor }}>
            A message from the heart
          </p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">{content.title}</h1>
          {content.recipientName ? (
            <p className="text-lg">For {content.recipientName}</p>
          ) : null}
        </header>

        <TemplateImage src={content.imageUrl} alt={`A photo for ${content.title}`} />

        <section id="apology-message" className="rounded-2xl border border-black/10 bg-white/70 p-6 sm:p-10">
          <p className="whitespace-pre-wrap text-lg leading-8">{content.message}</p>
          {content.closingMessage ? <p className="mt-5 whitespace-pre-wrap text-base leading-7">{content.closingMessage}</p> : null}
        </section>

        <footer className="space-y-5 text-center">
          <a
            href="#apology-message"
            className="inline-flex rounded-lg px-6 py-3 font-semibold text-white"
            style={{ backgroundColor: theme.accentColor }}
          >
            {content.buttonLabel}
          </a>
          <TemplateAudio src={content.musicUrl} />
        </footer>
      </article>
    </main>
  );
}

export default ApologyTemplate;
