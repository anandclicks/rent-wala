"use client";

import { useState } from "react";
import { BadgeIndianRupee, Check, Loader2, PhoneCall } from "lucide-react";
import { rupees, useSiteSettings } from "@/lib/client-api";
import { confirmAction } from "@/components/ConfirmDialog";

// Defaults until Settings load (both are editable in Admin → Settings).
export const PAID_PLAN_FEE = 1100;
const PAID_PLAN_COMMISSION = 10;

const BENEFITS = [
  "We generate tenant leads for your property",
  "Our sales executive does the property visits",
  "Our team closes the deal for you",
  "No effort from you to fill empty beds or rooms",
  "See rooms filled / vacant on your dashboard",
];

/**
 * The paid plan: a monthly fee per property (₹1,100 by default) and a one-time commission on each
 * deal we close. Asking for it flags the listing for the sales team to call.
 */
export default function PaidPlanOffer({ listing, onChange, compact = false }) {
  const settings = useSiteSettings();
  const fee = settings?.premiumMonthlyPrice ?? PAID_PLAN_FEE;
  const commission = settings?.commissionPercent ?? PAID_PLAN_COMMISSION;
  const [plan, setPlan] = useState(listing.plan || "FREE");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const request = async () => {
    const ok = await confirmAction({
      title: "Ask for the paid plan?",
      message: "Our sales team will call you to explain the plan and take payment. Nothing is charged now.",
      details: [
        ["Monthly fee", `${rupees(fee)} per property`],
        ["Commission", `${commission}% on each deal we close`],
        ["Property", listing.title],
      ],
      confirmLabel: "Yes, call me",
    });
    if (!ok) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/listings/${listing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request-paid" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not send your request");
      setPlan("PAID_REQUESTED");
      onChange?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (plan === "PAID") {
    return (
      <p className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-xs font-bold text-success">
        <Check className="h-3.5 w-3.5" /> Paid plan active
      </p>
    );
  }

  if (plan === "PAID_REQUESTED") {
    return compact ? (
      <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand-dark">
        <PhoneCall className="h-3.5 w-3.5" /> Paid plan requested
      </p>
    ) : (
      <div className="card border-brand/30 bg-brand-soft p-5 text-center sm:p-6">
        <PhoneCall className="mx-auto h-6 w-6 text-brand" />
        <p className="mt-2 font-bold text-ink">Paid plan requested</p>
        <p className="mt-1 text-sm text-muted">Our sales team will call you shortly to complete the registration.</p>
      </div>
    );
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={request}
        disabled={busy}
        className="inline-flex items-center gap-1 rounded-full border border-brand/40 px-2.5 py-1 text-xs font-bold text-brand hover:bg-brand-soft"
      >
        {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <BadgeIndianRupee className="h-3 w-3" />}
        Go Paid · ₹{fee.toLocaleString("en-IN")}/month
      </button>
    );
  }

  return (
    <div className="card overflow-hidden shadow-card">
      <div className="bg-gradient-to-br from-brand to-brand-darker p-5 text-white sm:p-6">
        <p className="text-xs font-bold uppercase tracking-wider text-white/80">Optional · Paid plan</p>
        <h3 className="mt-1 text-xl font-bold">Let us fill your property for you</h3>
        <p className="mt-2 text-3xl font-extrabold">
          ₹{fee.toLocaleString("en-IN")}
          <span className="text-sm font-medium text-white/80"> per property per month</span>
        </p>
      </div>
      <div className="p-5 sm:p-6">
        <ul className="space-y-2.5">
          {BENEFITS.map((b) => (
            <li key={b} className="flex gap-2 text-sm text-ink">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
              {b}
            </li>
          ))}
        </ul>
        <p className="mt-4 rounded-lg bg-surface px-3 py-2 text-xs text-muted">
          After a deal is closed, we charge a one-time{" "}
          <span className="font-semibold text-ink">{commission}% commission</span> on that deal.
          Have more properties? It&apos;s ₹{fee.toLocaleString("en-IN")} a month for each one.
        </p>
        {error && <p className="mt-3 text-sm font-medium text-danger">{error}</p>}
        <button type="button" onClick={request} disabled={busy} className="btn btn-primary mt-5 w-full">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Yes, I want the paid plan
        </button>
        <p className="mt-2 text-center text-xs text-muted">
          No payment now — our sales team will call you to explain and complete it.
        </p>
      </div>
    </div>
  );
}
