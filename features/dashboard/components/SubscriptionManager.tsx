"use client";

import { useEffect, useState } from "react";

interface Plan { id: string; name: string; description: string; priceMinor: number; currency: string; billingInterval: "MONTHLY" | "YEARLY"; qrLimit: number; features: unknown; }
interface Payment { id: string; amountMinor: number; currency: string; status: string; paidAt: string | null; createdAt: string; }
interface CurrentSubscription { id: string; provider: string; status: string; currentPeriodStart: string | null; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean; plan: Plan; providerSubscriptionId: string | null; payments: Payment[]; }
function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value && typeof value === "object" && !Array.isArray(value)); }
function formatMoney(amountMinor: number, currency: string): string {
  const options = new Intl.NumberFormat(undefined, { style: "currency", currency }).resolvedOptions();
  return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amountMinor / 10 ** (options.maximumFractionDigits ?? 2));
}

export function SubscriptionManager() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscription, setSubscription] = useState<CurrentSubscription | null>(null);
  const [message, setMessage] = useState("Loading subscription…");
  const [busy, setBusy] = useState("");
  async function load() {
    const [currentResponse, plansResponse] = await Promise.all([fetch("/api/subscriptions/current"), fetch("/api/subscriptions/plans")]);
    const [currentBody, plansBody]: unknown[] = await Promise.all([currentResponse.json().catch(() => null), plansResponse.json().catch(() => null)]);
    if (currentResponse.status === 401) { setMessage("Sign in to manage your subscription."); return; }
    if (!currentResponse.ok || !isRecord(currentBody)) throw new Error("Could not load your subscription.");
    if (!plansResponse.ok || !isRecord(plansBody) || !Array.isArray(plansBody.data)) throw new Error("Could not load available plans.");
    setSubscription(isRecord(currentBody.data) ? currentBody.data as unknown as CurrentSubscription : null);
    setPlans(plansBody.data.filter(isRecord) as unknown as Plan[]);
    setMessage("");
  }
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(load).catch((error: unknown) => { if (!cancelled) setMessage(error instanceof Error ? error.message : "Could not load subscription."); });
    return () => { cancelled = true; };
  }, []);
  async function checkout(planId: string) {
    setBusy(planId);
    setMessage("");
    try {
      const response = await fetch("/api/subscriptions/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ planId }) });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || !isRecord(body) || !isRecord(body.data) || typeof body.data.url !== "string") throw new Error(isRecord(body) && typeof body.error === "string" ? body.error : "Could not start checkout.");
      window.location.assign(body.data.url);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not start checkout."); setBusy(""); }
  }
  async function cancel() {
    if (!subscription) return;
    setBusy(subscription.id);
    try {
      const response = await fetch("/api/subscriptions/cancel", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ subscriptionId: subscription.id }) });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(isRecord(body) && typeof body.error === "string" ? body.error : "Could not cancel subscription.");
      setMessage("Subscription cancelled.");
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not cancel subscription."); }
    finally { setBusy(""); }
  }
  async function managePlan() {
    setBusy("portal");
    setMessage("");
    try {
      const response = await fetch("/api/subscriptions/portal", { method: "POST" });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || !isRecord(body) || !isRecord(body.data) || typeof body.data.url !== "string") throw new Error(isRecord(body) && typeof body.error === "string" ? body.error : "Could not open subscription portal.");
      window.location.assign(body.data.url);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not open subscription portal."); setBusy(""); }
  }
  const canCancel = Boolean(subscription && ["ACTIVE", "PAST_DUE", "UNPAID"].includes(subscription.status) && subscription.providerSubscriptionId);
  return <div className="space-y-6">
    <p role="status" aria-live="polite" className="text-sm text-stone-700">{message}</p>
    <section className="rounded-lg border border-black/10 bg-white p-5"><h2 className="text-lg font-semibold">Current plan</h2>{subscription ? <div className="mt-3 space-y-2 text-sm"><p><strong>{subscription.plan.name}</strong> · {subscription.status.toLowerCase()}</p><p>{subscription.plan.qrLimit} QR codes per billing period</p><p>Billing: {formatMoney(subscription.plan.priceMinor, subscription.plan.currency)} / {subscription.plan.billingInterval.toLowerCase().replace("ly", "")}</p>{subscription.currentPeriodEnd ? <p>Period ends {new Date(subscription.currentPeriodEnd).toLocaleDateString()}</p> : null}{subscription.cancelAtPeriodEnd ? <p>This subscription is set to cancel at period end.</p> : null}{subscription.provider === "macropay" && subscription.providerSubscriptionId ? <button className="mt-2 rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={Boolean(busy)} onClick={() => void managePlan()} type="button">{busy === "portal" ? "Opening portal…" : "Manage plan and billing"}</button> : null}{canCancel ? <button className="ml-2 mt-2 rounded border border-red-300 px-3 py-2 text-sm text-red-800 disabled:opacity-50" disabled={Boolean(busy)} onClick={() => void cancel()} type="button">Cancel subscription</button> : null}{subscription.payments.length ? <div className="pt-3"><h3 className="font-medium">Recent payments</h3><ul className="mt-2 divide-y">{subscription.payments.map((payment) => <li key={payment.id} className="flex justify-between gap-3 py-2"><span>{formatMoney(payment.amountMinor, payment.currency)} · {payment.status.toLowerCase()}</span><time>{new Date(payment.paidAt ?? payment.createdAt).toLocaleDateString()}</time></li>)}</ul></div> : null}</div> : <p className="mt-2 text-sm text-stone-600">No current subscription.</p>}</section>
    <section className="space-y-3"><h2 className="text-lg font-semibold">Available plans</h2>{plans.length ? plans.map((plan) => <article key={plan.id} className="rounded-lg border border-black/10 bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="font-semibold">{plan.name}</h3><p className="mt-1 text-sm text-stone-700">{plan.description}</p><p className="mt-2 text-sm">{plan.priceMinor} {plan.currency} / {plan.billingInterval.toLowerCase().replace("ly", "")} · {plan.qrLimit} QR codes</p></div>{!subscription ? <button className="rounded bg-stone-900 px-4 py-2 text-sm text-white disabled:opacity-50" disabled={Boolean(busy)} onClick={() => void checkout(plan.id)} type="button">{busy === plan.id ? "Opening checkout…" : "Choose plan"}</button> : null}</div></article>) : <p className="rounded-lg border border-dashed bg-white p-5 text-sm text-stone-600">No plans are configured for checkout yet. Plans need an owner-approved price, currency, billing period, and allowance.</p>}</section>
  </div>;
}
