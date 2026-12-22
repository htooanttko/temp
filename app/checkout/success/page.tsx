import Link from "next/link";

export default function CheckoutSuccessPage() {
  return <main className="mx-auto max-w-xl space-y-4 p-8">
    <h1 className="text-2xl font-semibold">Checkout submitted</h1>
    <p>Your subscription will appear after the payment provider confirms it through a verified webhook. This redirect alone does not activate access.</p>
    <Link href="/" className="underline">Return home</Link>
  </main>;
}
