import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-black/10 bg-white">
      <nav className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-4" aria-label="Main navigation">
        <Link className="text-lg font-bold" href="/">Mr. Antt</Link>
        <div className="flex items-center gap-5 text-sm">
          <Link href="/templates">Templates</Link>
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/sign-in">Sign in</Link>
        </div>
      </nav>
    </header>
  );
}
