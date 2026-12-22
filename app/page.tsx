import Link from "next/link";
import { SiteHeader } from "@/components/layout/SiteHeader";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 py-16 sm:py-24">
        <section className="max-w-3xl space-y-6">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-stone-600">
            Personal websites, made simple
          </p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            Make a page that says it your way.
          </h1>
          <p className="max-w-2xl text-lg leading-8 text-stone-700">
            Choose a template for a gift or an apology, then make the words and details your own.
          </p>
          <Link
            className="inline-flex rounded-md bg-stone-900 px-5 py-3 font-medium text-white"
            href="/templates"
          >
            Browse templates
          </Link>
        </section>
      </main>
    </>
  );
}
