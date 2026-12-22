import Link from "next/link";

export default function CheckoutCancelledPage() {
  return <main className="mx-auto max-w-xl space-y-4 p-8">
    <h1 className="text-2xl font-semibold">Checkout cancelled</h1>
    <p>No subscription was activated. Your saved project remains available.</p>
    <Link href="/" className="underline">Return home</Link>
  </main>;
}
