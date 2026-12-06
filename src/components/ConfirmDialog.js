"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AlertTriangle, HelpCircle, X } from "lucide-react";

/*
 * One confirmation box for the whole site, used in place of the browser's confirm()/prompt().
 *
 *   if (!(await confirmAction({ title: "Delete listing?", message: "...", confirmLabel: "Delete", tone: "danger" }))) return;
 *
 * With `fields`, it also collects input and resolves to { [name]: value } (or null when cancelled):
 *
 *   const v = await confirmAction({ title: "Reject listing", fields: [{ name: "reason", label: "Reason", required: true }] });
 */

let current = null;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function confirmAction(options) {
  return new Promise((resolve) => {
    // A second request replaces an open box; the first one counts as cancelled.
    current?.resolve(current.fields?.length ? null : false);
    current = { ...options, id: Date.now() + Math.random(), resolve };
    emit();
  });
}

function close(result) {
  if (!current) return;
  current.resolve(result);
  current = null;
  emit();
}

export default function ConfirmHost() {
  const dialog = useSyncExternalStore(
    subscribe,
    () => current,
    () => null
  );
  if (!dialog) return null;
  return <ConfirmBox key={dialog.id} dialog={dialog} />;
}

function ConfirmBox({ dialog }) {
  const {
    title,
    message,
    details,
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    tone = "primary",
    fields = [],
  } = dialog;
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, f.defaultValue ?? ""])));
  const confirmRef = useRef(null);
  const firstFieldRef = useRef(null);
  const danger = tone === "danger";
  const cancelled = fields.length ? null : false;

  useEffect(() => {
    (firstFieldRef.current || confirmRef.current)?.focus();
    const onKey = (e) => e.key === "Escape" && close(cancelled);
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [cancelled]);

  const submit = (e) => {
    e.preventDefault();
    close(fields.length ? Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v])) : true);
  };

  const Icon = danger ? AlertTriangle : HelpCircle;

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={() => close(cancelled)}
        className="absolute inset-0 animate-fade-in bg-navy/50 backdrop-blur-[2px]"
      />
      <form
        onSubmit={submit}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={message ? "confirm-message" : undefined}
        className="relative w-full max-w-md animate-sheet-up rounded-t-2xl border border-line bg-white shadow-pop sm:animate-scale-in sm:rounded-2xl"
      >
        <button type="button" onClick={() => close(cancelled)} aria-label="Close" className="icon-btn absolute right-3 top-3">
          <X className="h-5 w-5" />
        </button>
        <div className="flex gap-4 px-6 pb-2 pt-6">
          <span
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${danger ? "bg-danger/10 text-danger" : "bg-brand-light text-brand"}`}
          >
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0 pr-6">
            <h2 id="confirm-title" className="text-lg font-bold text-ink">
              {title}
            </h2>
            {message && (
              <p id="confirm-message" className="mt-1 text-sm text-muted">
                {message}
              </p>
            )}
            {details?.length > 0 && (
              <dl className="mt-3 space-y-1 rounded-lg bg-surface px-3 py-2 text-sm">
                {details.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-right font-semibold text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>

        {fields.length > 0 && (
          <div className="space-y-3 px-6 pt-2">
            {fields.map((f, i) => {
              const common = {
                ref: i === 0 ? firstFieldRef : undefined,
                value: values[f.name],
                required: f.required,
                placeholder: f.placeholder,
                onChange: (e) => setValues((v) => ({ ...v, [f.name]: e.target.value })),
                className: "input mt-1 text-sm",
              };
              return (
                <label key={f.name} className="block">
                  <span className="label">
                    {f.label}
                    {!f.required && <span className="font-normal text-muted"> (optional)</span>}
                  </span>
                  {f.type === "textarea" ? (
                    <textarea rows={3} {...common} />
                  ) : f.type === "select" ? (
                    <select {...common}>
                      {f.options.map((o) => (
                        <option key={o.value ?? o} value={o.value ?? o}>
                          {o.label ?? o}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input type={f.type || "text"} min={f.min} {...common} />
                  )}
                </label>
              );
            })}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 px-6 py-5 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => close(cancelled)} className="btn btn-outline">
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="submit"
            className={danger ? "btn bg-danger text-white hover:bg-danger/90" : "btn btn-primary"}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
