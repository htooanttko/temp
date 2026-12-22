import type { CSSProperties } from "react";
import { TemplateAudio, TemplateImage } from "@/templates/shared/TemplateMedia";
import type { TemplateRendererProps } from "@/templates/shared/types";

function GiftTemplate({ content, theme }: TemplateRendererProps) {
  const style = {
    backgroundColor: theme.backgroundColor,
    color: theme.textColor,
    "--template-accent": theme.accentColor,
    fontFamily:
      theme.fontFamily === "serif"
        ? "Georgia, serif"
        : theme.fontFamily === "mono"
          ? "ui-monospace, SFMono-Regular, monospace"
          : "inherit",
  } as CSSProperties;

  return (
    <main className="min-h-[70vh] px-5 py-12 text-center sm:py-20" style={style}>
      <article className="mx-auto flex max-w-4xl flex-col gap-8">
        <header className="space-y-4">
          {content.recipientName ? (
            <p className="text-sm font-semibold uppercase tracking-[0.18em]" style={{ color: theme.accentColor }}>
              Made for {content.recipientName}
            </p>
          ) : null}
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">{content.title}</h1>
          <p className="mx-auto max-w-2xl text-lg leading-8">A little page made just for you.</p>
        </header>

        <TemplateImage src={content.imageUrl} alt={`A photo for ${content.title}`} />

        <section id="gift-message" className="mx-auto max-w-2xl space-y-5 py-4">
          <p className="whitespace-pre-wrap text-lg leading-8">{content.message}</p>
          {content.closingMessage ? <p className="whitespace-pre-wrap text-base leading-7">{content.closingMessage}</p> : null}
          <a
            href="#gift-message"
            className="inline-flex rounded-full px-6 py-3 font-semibold text-white"
            style={{ backgroundColor: theme.accentColor }}
          >
            {content.buttonLabel}
          </a>
        </section>

        <TemplateAudio src={content.musicUrl} />
      </article>
    </main>
  );
}

export default GiftTemplate;
