"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function MockCheckoutButton({ planId }: { planId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function complete() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/payments/mock/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planId }),
      });
      if (!response.ok) throw new Error("Could not complete the test checkout.");
      router.push("/checkout/mock?complete=1");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not complete the test checkout.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-3">
    <button type="button" onClick={complete} disabled={busy} className="rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-50">
      {busy ? "Completing…" : "Complete test checkout"}
    </button>
    {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
  </div>;
}
