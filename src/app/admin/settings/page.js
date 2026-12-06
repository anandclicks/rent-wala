"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/client-api";
import { confirmAction } from "@/components/ConfirmDialog";

const NUMBER_FIELDS = [
  ["premiumMonthlyPrice", "Paid plan price (₹ per property per month)", 1],
  ["commissionPercent", "Booking commission (%)", 0.5],
  ["callConnectFee", "Call-connect fee for customers (₹)", 1],
];

const TOGGLES = [
  ["commissionOnPaidPlan", "Charge booking commission on paid-plan properties too"],
  ["reApprovalOnEdit", "Send a live listing back for approval when the owner edits it"],
  ["freeOwnerLeadDetails", "Free owners can see lead names and phone numbers (off: they only see that a lead came in)"],
  ["ownerCanUpdateOccupancy", "Paid owners can update beds filled / vacant themselves (off: only the sales team)"],
  ["callConnectEnabled", "Charge the call-connect fee (phase 1: keep off)"],
];

export default function AdminSettingsPage() {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ text: "", ok: true });

  useEffect(() => {
    api("/api/settings")
      .then((d) => setForm(d.settings))
      .catch((err) => setMessage({ text: err.message, ok: false }));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: "Save site settings?",
      message: "Prices, numbers and rules change across the whole site straight away.",
      confirmLabel: "Save settings",
    });
    if (!ok) return;
    setSaving(true);
    setMessage({ text: "", ok: true });
    try {
      const body = Object.fromEntries(
        [...["callNumber", "whatsappNumber"], ...NUMBER_FIELDS.map(([k]) => k), ...TOGGLES.map(([k]) => k)].map((k) => [k, form[k]])
      );
      const d = await api("/api/admin/settings", { method: "PATCH", body });
      setForm(d.settings);
      setMessage({ text: "Settings saved.", ok: true });
    } catch (err) {
      setMessage({ text: err.message, ok: false });
    } finally {
      setSaving(false);
    }
  };

  if (!form) return <p className="text-muted">{message.text || "Loading..."}</p>;
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div>
      <h1 className="text-2xl font-bold text-ink">Site Settings</h1>
      <p className="mt-1 text-sm text-muted">Contact numbers, plan pricing and the rules for owners and leads.</p>

      <form onSubmit={save} className="mt-8 max-w-2xl space-y-6">
        <div className="card space-y-4 p-6">
          <p className="font-semibold text-ink">Contact numbers</p>
          <label className="block">
            <span className="label">Call number (property pages and footer)</span>
            <input required value={form.callNumber} onChange={(e) => set("callNumber", e.target.value)} className="input" placeholder="+919876543210" />
          </label>
          <label className="block">
            <span className="label">WhatsApp number</span>
            <input required value={form.whatsappNumber} onChange={(e) => set("whatsappNumber", e.target.value)} className="input" placeholder="+919876543210" />
          </label>
        </div>

        <div className="card grid gap-4 p-6 sm:grid-cols-3">
          <p className="font-semibold text-ink sm:col-span-3">Pricing</p>
          {NUMBER_FIELDS.map(([k, label, step]) => (
            <label key={k} className="block">
              <span className="label">{label}</span>
              <input type="number" min={0} step={step} required value={form[k]} onChange={(e) => set(k, e.target.value)} className="input" />
            </label>
          ))}
        </div>

        <div className="card space-y-3 p-6">
          <p className="font-semibold text-ink">Rules</p>
          {TOGGLES.map(([k, label]) => (
            <label key={k} className="flex items-start gap-3 text-sm text-ink">
              <input type="checkbox" className="mt-1" checked={Boolean(form[k])} onChange={(e) => set(k, e.target.checked)} />
              {label}
            </label>
          ))}
        </div>

        {message.text && <p className={`text-sm ${message.ok ? "text-success" : "text-danger"}`}>{message.text}</p>}
        <button type="submit" disabled={saving} className="btn btn-primary">
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save Settings
        </button>
      </form>
    </div>
  );
}
